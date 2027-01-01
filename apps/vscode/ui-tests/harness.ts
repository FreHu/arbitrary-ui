// Runs UI tests in a real VS Code, pinned, with the built extension and a fresh profile, on a folder of
// files each test writes. They check what VS Code and the preview render together: menus,
// editors, the webview. A test has a VS Code of its own (`withVSCode`) or shares one with the
// tests of its `describe` (`session`). With `UI_VIDEO=1` every session is recorded, at a pace to follow; the
// videos land in screenshots/vscode-ui-tests/.
import assert from 'node:assert/strict';
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { after, before } from 'node:test';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import {
	_electron as electron,
	type FrameLocator,
	type Locator,
	type Page
} from 'playwright';
import { screenshotDir } from '../../../scripts/lib/screenshot-dir.ts';

const extensionRoot = join(import.meta.dirname, '..');
const repoRoot = join(extensionRoot, '..', '..');

/** Pins the VS Code version so a run doesn't change with releases; `UI_VSCODE_VERSION` tries another. */
const VSCODE_VERSION = process.env.UI_VSCODE_VERSION || '1.145.0';

const WINDOW = { width: 1280, height: 800 };

/** Tells whether to record each session, with a pause at each step to read what it does. */
const VIDEO = !!process.env.UI_VIDEO;

/** Names the extension as a development run loads it (apps/vscode/AGENTS.md). */
const EXTENSION_ID = 'frehu.arbitrary-ui-vscode';

/** Finds files named `name` anywhere under `dir`. */
function filesNamed(dir: string, name: string): string[] {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true, recursive: true })
		.filter((e) => e.isFile() && e.name === name)
		.map((e) => join(e.parentPath, e.name));
}

/**
 * Gives the extension's log lines (Output → Arbitrary UI) written at `since` or later, from its file
 * in the profile's logs. A line starts with its local time, `2026-12-12 20:31:05.123`; the lines
 * after it, up to the next, are its own.
 */
function extensionLogSince(userDataDir: string, since: number): string[] {
	const out: string[] = [];
	for (const file of filesNamed(
		join(userDataDir, 'logs'),
		'Arbitrary UI.log'
	)) {
		let keep = false;
		for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
			const at = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3}/.exec(line)?.[0];
			if (at) keep = new Date(at.replace(' ', 'T')).getTime() >= since;
			if (keep && line) out.push(line);
		}
	}
	return out;
}

/** Gives a quiet, identical window every run; menus and dialogs drawn in the page, where Playwright sees them. */
const USER_SETTINGS = {
	'workbench.colorTheme': 'Default Dark Modern',
	'workbench.startupEditor': 'none',
	'workbench.tips.enabled': false,
	'workbench.secondarySideBar.defaultVisibility': 'hidden',
	'workbench.enableExperiments': false,
	'window.zoomLevel': 0,
	'window.restoreWindows': 'none',
	'window.titleBarStyle': 'custom',
	'window.menuStyle': 'custom',
	'window.dialogStyle': 'custom',
	'files.simpleDialog.enable': true,
	'editor.fontSize': 14,
	'editor.minimap.enabled': false,
	'files.autoSave': 'off',
	'update.mode': 'none',
	'telemetry.telemetryLevel': 'off',
	'extensions.autoCheckUpdates': false,
	'extensions.ignoreRecommendations': true,
	'security.workspace.trust.enabled': false,
	'git.enabled': false,
	'chat.disableAIFeatures': true
};

/**
 * Started from a terminal inside VS Code, the environment carries ELECTRON_RUN_AS_NODE (Code.exe
 * would start as plain Node) and VSCODE_* handles (the window would join the running VS Code).
 */
const cleanEnv = () =>
	Object.fromEntries(
		Object.entries(process.env).filter(
			([k]) => !/^(ELECTRON_|VSCODE_)/i.test(k)
		)
	) as Record<string, string>;

export interface VSCode {
	page: Page;
	/** Holds the workspace folder, with the test's files in it. */
	folder: string;
	/** Holds VS Code's profile: `User/settings.json` changes the settings of the running window. */
	userDataDir: string;
	/** Shows what the test is doing in a bar over the window (and the video), and logs it. It waits for nothing. */
	step(label: string): Promise<void>;
	/**
	 * Replaces the active editor's whole text, pasted: typed, Monaco would indent each line
	 * and close brackets on its own.
	 */
	replaceText(text: string): Promise<void>;
	/** Puts `text` on the clipboard, as copied in another program. */
	copy(text: string): Promise<void>;
}

/** Resolves the app's examples, by their path under packages/examples/src: `tables`, `comparisons/config-per-environment`. */
export const example = (path: string) =>
	join(repoRoot, 'packages', 'examples', 'src', path);

/** Resolves the UI tests' own folders, by their path under ui-tests/fixtures: `markdown-folder`. */
export const fixture = (path: string) =>
	join(import.meta.dirname, 'fixtures', path);

/** Encodes `text` as UTF-16LE with its byte-order mark, as Windows tools save it. */
export const utf16 = (text: string) =>
	new Uint8Array([0xff, 0xfe, ...Buffer.from(text, 'utf16le')]);

export interface Options {
	examples?: string[];
	files?: Record<string, string | Uint8Array>;
	settings?: Record<string, unknown>;
	/** Sets VS Code's display language (`cs`): its own UI stays English, the extension's follows. */
	locale?: string;
	/** Leave "open every … file with Arbitrary UI?" to the test instead of answering Not now. */
	askDefault?: boolean;
	/** Opens the folder without trusting it, as VS Code's Restricted Mode does. */
	untrusted?: boolean;
	/** Adds environment variables for VS Code and the extension: `ARBITRARY_UI_SEEN_VERSION`, `ARBITRARY_UI_WEB_STAND_IN`. */
	env?: Record<string, string>;
}

/** Describes a started VS Code: what each test gets, and what the harness needs to end it. */
interface Started {
	/** Gives the test called `name`'s view of the window: its steps are labeled and timed as its own. */
	forTest(name: string): VSCode;
	/** Resets the window to a fresh start: no editors (unsaved ones dropped), no notifications, the Explorer folded. */
	reset(): Promise<void>;
	/**
	 * Screenshots the window as `name` failed it, and prints the page's errors since `since` and the
	 * extension's log since `startedAt`.
	 */
	failed(name: string, since: number, startedAt: number): Promise<void>;
	/** Counts the errors the page has logged: `failed` prints those after it. */
	errorCount(): number;
	/** Closes VS Code; a video goes to `name`.webm, `.failed` in the name when `failed`. */
	close(name: string, failed: boolean): Promise<void>;
}

const outDir = screenshotDir('vscode-ui-tests');

/**
 * Starts a fresh VS Code on a folder holding copies of `examples` (each by its own name, so a
 * test may change them) and `files` (path → text, or bytes for a binary file).
 */
async function start(name: string, opts: Options): Promise<Started> {
	const stateDir = join(
		repoRoot,
		'.scratch',
		'claude',
		'vscode-ui-tests',
		name
	);
	const folder = join(stateDir, 'workspace');
	rmSync(stateDir, { recursive: true, force: true });
	mkdirSync(folder, { recursive: true });
	mkdirSync(outDir, { recursive: true });
	for (const path of opts.examples ?? [])
		cpSync(path, join(folder, basename(path)), { recursive: true });
	for (const [path, text] of Object.entries(opts.files ?? {})) {
		mkdirSync(dirname(join(folder, path)), { recursive: true });
		writeFileSync(join(folder, path), text);
	}
	const userDataDir = join(stateDir, 'user-data');
	mkdirSync(join(userDataDir, 'User'), { recursive: true });
	writeFileSync(
		join(userDataDir, 'User', 'settings.json'),
		JSON.stringify(
			{
				...USER_SETTINGS,
				...(opts.untrusted && {
					'security.workspace.trust.enabled': true,
					'security.workspace.trust.startupPrompt': 'never',
					'security.workspace.trust.banner': 'never'
				}),
				...opts.settings
			},
			null,
			2
		)
	);
	if (opts.locale) fakeLanguagePack(userDataDir, opts.locale);

	const executablePath = await downloadAndUnzipVSCode({
		version: VSCODE_VERSION,
		cachePath: join(repoRoot, '.vscode-test')
	});
	const app = await electron.launch({
		executablePath,
		env: { ...cleanEnv(), ...opts.env },
		...(VIDEO && {
			recordVideo: { dir: join(stateDir, 'video'), size: WINDOW }
		}),
		args: [
			folder,
			`--extensionDevelopmentPath=${extensionRoot}`,
			`--user-data-dir=${userDataDir}`,
			// Else VS Code reads what this machine's own one keeps for all profiles: the folders trusted.
			`--shared-data-dir=${join(stateDir, 'shared-data')}`,
			`--extensions-dir=${join(stateDir, 'extensions')}`,
			...(opts.untrusted ? [] : ['--disable-workspace-trust']),
			'--skip-welcome',
			'--skip-release-notes',
			'--disable-gpu-sandbox',
			// Neither a container's root nor GitHub's Ubuntu lets it have one.
			...(process.platform === 'linux' ? ['--no-sandbox'] : []),
			'--force-device-scale-factor=1',
			'--new-window',
			// The extension's own log at its finest: `failed` prints a test's part of it.
			`--log=${EXTENSION_ID}:debug`,
			...(opts.locale ? [`--locale=${opts.locale}`] : [])
		]
	});
	const page = await app.firstWindow();
	await app.browserWindow(page).then((w) =>
		w.evaluate((win, size) => {
			win.unmaximize();
			win.setContentSize(size.width, size.height);
			// Beyond the screen's edge and without the keyboard: whoever works here isn't disturbed. A window minimized
			// draws nothing and drops keys, so every test after it would wait in vain.
			const away = () => {
				win.setPosition(-3 * size.width, 0);
				win.blur();
			};
			win.setSkipTaskbar(true);
			win.on('minimize', () => {
				win.showInactive();
				away();
			});
			away();
		}, WINDOW)
	);
	await page.locator('.monaco-workbench').waitFor();
	// Every profile is fresh, so the extension asks once per kind of file opened; a test that
	// checks the question keeps it.
	if (!opts.askDefault)
		await page.addLocatorHandler(
			page
				.locator('.notification-toast')
				.filter({ hasText: 'with Arbitrary UI from now on?' }),
			(toast) => toast.getByRole('button', { name: 'Not now' }).click()
		);
	// Holds the preview's errors and CSP refusals, printed when a test fails.
	const errors: string[] = [];
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text());
	});
	page.on('pageerror', (e) => errors.push(e.message));

	const copy = (text: string) =>
		app.evaluate(({ clipboard }, t) => clipboard.writeText(t), text);
	const replaceText = async (text: string) => {
		await copy(text);
		await page
			.locator('.editor-group-container.active .monaco-editor .view-lines')
			.first()
			.click();
		await page.keyboard.press('Control+A');
		await page.keyboard.press('Control+V');
	};

	const forTest = (test: string): VSCode => {
		const started = performance.now();
		const step = async (label: string) => {
			const at = ((performance.now() - started) / 1000).toFixed(1);
			console.log(`  [${test} +${at}s] ${label}`);
			await page.evaluate((text) => {
				let bar = document.getElementById('ui-test-step');
				if (!bar) {
					bar = document.createElement('div');
					bar.id = 'ui-test-step';
					bar.style.cssText =
						'position:fixed;left:0;right:0;bottom:22px;z-index:100000;pointer-events:none;'
						+ 'padding:6px 12px;font:600 15px system-ui;color:#fff;background:#b3006bdd';
					document.body.append(bar);
				}
				bar.textContent = text;
			}, `${test}: ${label}`);
			// Long enough to read on the video.
			if (VIDEO) await page.waitForTimeout(700);
		};
		return {
			page,
			folder,
			userDataDir,
			step,
			replaceText,
			copy
		};
	};

	const reset = async () => {
		// Whatever a failed test left open first: a find in the Explorer, the Command Palette, a menu.
		for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
		await closeAllEditors(page);
		const dontSave = page
			.locator('.monaco-dialog-box')
			.getByRole('button', { name: "Don't Save" });
		const tabs = page.locator('.editor-group-container .tab');
		for (let i = 0; (await tabs.count()) > 0; i++) {
			if (i > 100) throw new Error('reset: the editors stay open');
			if (await dontSave.isVisible()) await dontSave.click();
			else await page.waitForTimeout(100);
		}
		await runCommand(page, 'Notifications: Clear All Notifications');
		await runCommand(page, 'Collapse Folders in Explorer');
	};

	const failed = async (test: string, since: number, startedAt: number) => {
		const own = errors.slice(since);
		if (own.length) console.log(`[${test}] console errors:\n${own.join('\n')}`);
		const logged = extensionLogSince(userDataDir, startedAt);
		if (logged.length)
			console.log(`[${test}] the extension's log:\n${logged.join('\n')}`);
		await page
			.screenshot({ path: join(outDir, `${test}.failed.png`) })
			.catch(() => {});
	};

	const close = async (video: string, hasFailed: boolean) => {
		if (VIDEO) await page.waitForTimeout(hasFailed ? 300 : 1000);
		const recording = page.video();
		await app.close();
		const path = await recording?.path();
		if (path)
			copyFileSync(
				path,
				join(outDir, `${video}${hasFailed ? '.failed' : ''}.webm`)
			);
	};

	return {
		forTest,
		reset,
		failed,
		errorCount: () => errors.length,
		close
	};
}

/**
 * Runs `body` against a VS Code of its own (see `start`). A video goes to
 * screenshots/vscode-ui-tests/<name>.webm; on failure a screenshot beside it.
 */
export async function withVSCode(
	name: string,
	opts: Options,
	body: (vs: VSCode) => Promise<void>
) {
	const vs = await start(name, opts);
	let failed = false;
	try {
		await body(vs.forTest(name));
	} catch (err) {
		failed = true;
		await vs.failed(name, 0, 0);
		throw err;
	} finally {
		await vs.close(name, failed);
	}
}

/**
 * Gives one VS Code to the tests of a node:test `describe`: called in its body, it starts VS Code
 * before the first test and closes it after the last. Each test calls `run` with its own name
 * (its steps and its screenshot on failure); the window is reset between tests (see
 * `Started.reset`), but the files, the settings and what the extension keeps carry over, in the
 * order the tests are written. A video is the whole session's: <name>.webm.
 */
export function session(name: string, opts: Options) {
	let vs: Started | undefined;
	let failed = false;
	let first = true;
	before(async () => {
		vs = await start(name, opts);
	});
	after(async () => {
		await vs?.close(name, failed);
	});
	return {
		async run(test: string, body: (vs: VSCode) => Promise<void>) {
			if (!vs) throw new Error(`${name}: VS Code didn't start`);
			const since = vs.errorCount();
			const startedAt = Date.now();
			try {
				if (!first) await vs.reset();
				first = false;
				await body(vs.forTest(test));
			} catch (err) {
				failed = true;
				await vs.failed(test, since, startedAt);
				throw err;
			}
		}
	};
}

/**
 * VS Code takes a display language only with its language pack installed; without one it stays
 * English, and so does `vscode.env.language`. A pack it has on record, translating none of VS
 * Code's own words, switches the language without a download from the Marketplace.
 */
function fakeLanguagePack(userDataDir: string, locale: string) {
	const translations = join(userDataDir, 'fake-language-pack.json');
	writeFileSync(translations, JSON.stringify({ contents: {} }));
	writeFileSync(
		join(userDataDir, 'languagepacks.json'),
		JSON.stringify({
			[locale]: {
				hash: 'ui-test',
				extensions: [],
				translations: { vscode: translations },
				label: locale
			}
		})
	);
}

/** Reads the JSON file at `path` once its text holds `text`, waiting up to 5 s for the extension to write it. */
export async function jsonOnceHolding(path: string, text: string) {
	const read = () => (existsSync(path) ? readFileSync(path, 'utf8') : '');
	for (let i = 0; i < 50 && !read().includes(text); i++)
		await new Promise((r) => setTimeout(r, 100));
	if (!existsSync(path)) throw new Error(`${basename(path)} wasn't written`);
	return JSON.parse(read()) as unknown;
}

/**
 * Answers the save dialog VS Code draws in the window (`files.simpleDialog.enable`) with `path`, a
 * whole path; without one, cancels it.
 */
export async function answerSaveDialog(page: Page, path?: string) {
	const input = page.locator('.quick-input-widget input');
	// The box of the list picked from just before is the same one: it is the dialog's once it suggests a path.
	await page.waitForFunction(() =>
		/[\\/]/.test(
			document.querySelector<HTMLInputElement>('.quick-input-widget input')
				?.value ?? ''
		)
	);
	await input.waitFor();
	if (path === undefined) {
		await page.keyboard.press('Escape');
		await input.waitFor({ state: 'hidden' });
		return;
	}
	await input.fill(path);
	await input.press('Enter');
	await input.waitFor({ state: 'hidden' });
}

/**
 * Presses a key that opens VS Code's input, F1 or Ctrl+P, and gives the input. As a preview opens or closes, the
 * keyboard now and then ends on the frame VS Code puts around it, which takes keys and does nothing with them until
 * a click. Nobody clicks here, so the workbench gets the keyboard back, and the key is pressed again.
 */
async function inputOn(page: Page, key: string) {
	const input = page.locator('.quick-input-widget input');
	for (let tries = 0; tries < 2; tries++) {
		await page.keyboard.press(key);
		const opened = await input.waitFor({ timeout: 3000 }).then(
			() => true,
			() => false
		);
		if (opened) return input;
		console.log(`  ${key} opened nothing: the keyboard goes back to VS Code`);
		// Into the preview and out again: the workbench takes itself to have the keyboard, so a click there moves nothing.
		await page.evaluate(() => {
			document.querySelector<HTMLElement>('iframe.webview.ready')?.focus();
			document
				.querySelector<HTMLElement>('.explorer-folders-view .monaco-list')
				?.focus();
		});
	}
	await page.keyboard.press(key);
	await input.waitFor();
	return input;
}

/** Runs a command by its label in the Command Palette, e.g. "Open Arbitrary UI to the Side"; its category ("View: ") may be left out. */
export async function runCommand(page: Page, label: string) {
	const input = await inputOn(page, 'F1');
	await input.fill(`>${label}`);
	await page
		.locator('.quick-input-list .monaco-list-row', {
			has: page.getByText(new RegExp(`^(.+: )?${escape(label)}$`))
		})
		.first()
		.click();
}

/** Closes every editor and editor group. F1 reaches VS Code from its own parts, not from inside a webview. */
export async function closeAllEditors(page: Page) {
	await runCommand(page, 'View: Close All Editor Groups');
}

/**
 * Opens `name` (in the Explorer's visible rows) with Arbitrary UI's editor, from Open With…; `editor`
 * picks another of ours by its name in that list.
 */
export async function openWithArbitraryUi(
	page: Page,
	name: string,
	editor = 'Arbitrary UI'
) {
	await explorerMenu(page, name, 'Open With...');
	await page
		.locator('.quick-input-list .monaco-list-row', {
			has: page.getByText(editor, { exact: true })
		})
		.first()
		.click();
	await page.locator('.tab.active', { hasText: name }).waitFor();
}

/**
 * Opens a workspace file through Quick Open and waits for its editor. `path` may name its folders
 * (`labeled/2026/aui.json`) where another file has the same name.
 */
export async function openFile(page: Page, path: string) {
	const fileName = path.slice(path.lastIndexOf('/') + 1);
	const input = await inputOn(page, 'Control+P');
	await input.fill(path);
	// By its exact name: `orders.json` also finds `orders.aui.json`, sometimes first.
	// Arrow keys, not a click: the list re-sorts as results come in, under the pointer.
	const exact = page.locator('.label-name', {
		hasText: new RegExp(`^${escape(fileName)}$`)
	});
	const focused = page.locator('.quick-input-list .monaco-list-row.focused');
	await page
		.locator('.quick-input-list .monaco-list-row', { has: exact })
		.first()
		.waitFor();
	for (let i = 0; !(await focused.filter({ has: exact }).count()); i++) {
		if (i > 20) throw new Error(`Quick Open: no ${path}`);
		await page.keyboard.press('ArrowDown');
	}
	await page.keyboard.press('Enter');
	await page.locator('.tab.active', { hasText: fileName }).waitFor();
}

/** Clicks Open Arbitrary UI to the Side in the active editor's title. */
export const clickOpenPreview = (page: Page) =>
	page
		.locator(
			'.editor-actions .action-label[aria-label^="Open Arbitrary UI to the Side"]'
		)
		.first()
		.click();

/** Finds a file's row in the Explorer. */
export const explorerRow = (page: Page, name: string) =>
	page.locator('.explorer-folders-view .monaco-list-row', {
		has: page.locator('.label-name', {
			hasText: new RegExp(`^${escape(name)}$`)
		})
	});

/**
 * Right-clicks a row of the Explorer, found or by its name, and picks `item` from its context menu. Rows
 * picked together stay picked.
 */
export async function explorerMenu(
	page: Page,
	row: string | Locator,
	item: string
) {
	const target = typeof row === 'string' ? explorerRow(page, row) : row;
	// A menu opened before VS Code has read the extension's menus lacks them for good: reopen it.
	const entry = page.locator('.context-view .action-label', {
		hasText: new RegExp(`^${escape(item)}$`)
	});
	for (let tries = 0; ; tries++) {
		await target.click({ button: 'right' });
		await page.locator('.context-view .monaco-menu').waitFor();
		if (await entry.first().isVisible()) break;
		await page.waitForTimeout(500);
		if (await entry.first().isVisible()) break;
		if (tries === 20)
			throw new Error(
				`No “${item}” in the menu of ${await target.innerText()}`
			);
		await page.keyboard.press('Escape');
	}
	await pickContextMenu(page, item);
}

/**
 * Picks `item` from the open context menu. Hovered, then Enter: a click that lands while the
 * menu is still opening is dropped, and the menu stays open.
 */
export async function pickContextMenu(page: Page, item: string) {
	const entry = page
		.locator('.context-view .action-item', {
			has: page.locator('.action-label', {
				hasText: new RegExp(`^${escape(item)}$`)
			})
		})
		.first();
	await entry.hover();
	await page
		.locator('.context-view .action-item.focused', { hasText: item })
		.waitFor();
	await page.keyboard.press('Enter');
	await page.locator('.context-view .monaco-menu').waitFor({ state: 'hidden' });
}

/** Finds the visible preview's page: the viewer, in the inner frame of VS Code's webview frame. */
export const preview = (page: Page): FrameLocator =>
	page
		.locator('iframe.webview.ready')
		.filter({ visible: true })
		.first()
		.contentFrame()
		.locator('iframe#active-frame')
		.contentFrame();

/** Reads the outermost table's column headings in the preview, once it shows one. */
export async function headings(view: FrameLocator): Promise<string[]> {
	const th = view.locator('.au-table').first().locator(':scope > thead th');
	await th.first().waitFor({ timeout: 20_000 });
	return (await th.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
}

/** Reads the preview's visible text, with whitespace collapsed. */
export const previewText = async (view: FrameLocator) =>
	(await view.locator('body').innerText()).replace(/\s+/g, ' ');

/** Waits until the preview's text has `text` in it. */
export async function previewShows(view: FrameLocator, text: string) {
	await view
		.locator('body')
		.filter({ hasText: text })
		.waitFor({ timeout: 20_000 });
}

/**
 * Turns Edit on or off in the preview, and gives its button. Previews share the mode and keep it for the next one, so
 * a test starts from what the one before left. Clicks it either way: VS Code takes the keyboard back to the
 * workbench as the editor opens, which closes a field opened meanwhile, and only a click keeps it in the webview.
 */
export async function setEdit(view: FrameLocator, on = true) {
	const button = view.getByRole('button', { name: 'Edit', exact: true });
	const isOn = (await button.getAttribute('aria-pressed')) === 'true';
	await button.click();
	if (isOn === on) await button.click();
	await view
		.getByRole('button', { name: 'Edit', exact: true, pressed: on })
		.waitFor();
	return button;
}

/** Renames in the file the column whose heading reads `heading`, the `nth` of them, to `to`, through its menu. */
export async function renameColumn(
	view: FrameLocator,
	heading: string,
	to: string,
	nth = 0
) {
	await view
		.locator('th', { hasText: heading })
		.nth(nth)
		.click({ button: 'right' });
	await view
		.getByRole('menuitemradio', { name: 'Rename the column in the file…' })
		.click();
	const name = view.getByRole('textbox', { name: 'Column name' });
	await name.fill(to);
	await name.press('Enter');
}

/** Finds the top line's Save view button while the view has changes not saved yet. */
export const unsavedViewButton = (view: FrameLocator) =>
	view.getByRole('button', { name: 'Save view, unsaved changes' });

/** Clicks Save view and waits until the changes are saved. */
export async function saveView(view: FrameLocator) {
	await unsavedViewButton(view).click();
	await unsavedViewButton(view).waitFor({ state: 'detached' });
}

/**
 * Waits until the editor showing `file` has a selection on the line that holds `text`: an Alt+click's.
 * Reads the editor itself, its cursor's line number and its selection, which it draws focused or not;
 * the status bar shows the position only while the editor has the keyboard, which a click in the
 * preview may take back.
 */
export async function selectsLineWith(page: Page, file: string, text: string) {
	const lines = readFileSync(file, 'utf8').split('\n');
	const line = lines.findIndex((l) => l.includes(text)) + 1;
	const editor = page
		.locator('.editor-group-container')
		.filter({ has: page.locator('.tab.active', { hasText: basename(file) }) })
		.locator('.monaco-editor')
		.first();
	await editor
		.locator('.line-numbers.active-line-number', {
			hasText: new RegExp(`^${line}$`)
		})
		.waitFor({ timeout: 10_000 });
	await editor.locator('.selected-text').first().waitFor();
}

/** Reads the active editor tab's label. */
export const activeTab = (page: Page) =>
	page.locator('.tab.active .label-name');

export const escape = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Waits until the file at `path` holds `text`, and fails saying what it holds instead. */
export async function fileHolds(path: string, text: string) {
	let held = '';
	for (let i = 0; i < 50; i++) {
		held = readFileSync(path, 'utf8');
		if (held === text) return;
		await new Promise((r) => setTimeout(r, 100));
	}
	assert.equal(held, text);
}
