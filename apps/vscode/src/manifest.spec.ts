// package.json against the code it describes: the commands, settings, file names and build
// output it names have to be the ones the extension registers, reads and writes. VS Code
// says nothing when they part: a menu item does nothing, a setting is ignored.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, SOURCE } from '@arbitrary-ui/core/i18n/index';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import { isAuiFile, isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import { vscodeCore } from './plugins';
import './install-core';
import {
	badgesOf,
	builtInName,
	builtInTheme,
	builtInThemes
} from '@arbitrary-ui/viewer/themes/index';

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), 'utf8');

interface Setting {
	type: string;
	default: unknown;
	enum?: unknown[];
	enumItemLabels?: string[];
	enumDescriptions?: string[];
}
interface MenuItem {
	command: string;
	when?: string;
}
const manifest = JSON.parse(read('../package.json')) as {
	version: string;
	main: string;
	l10n: string;
	icon: string;
	engines: { vscode: string };
	activationEvents: string[];
	contributes: {
		configuration: { properties: Record<string, Setting> };
		jsonValidation: { fileMatch: string[]; url: string }[];
		languages: { id: string; aliases: string[]; extensions: string[] }[];
		commands: { command: string; title: string }[];
		keybindings: (MenuItem & { key: string; mac?: string })[];
		menus: Record<string, MenuItem[]>;
		customEditors: {
			viewType: string;
			displayName: string;
			priority: string;
			selector: { filenamePattern: string }[];
		}[];
	};
};
/** Reads the extension host's code: `extension.ts` and the modules beside it. */
const host = readdirSync(new URL('.', import.meta.url))
	.filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
	.map((f) => read(`./${f}`))
	.join('\n');

/** Reads the manifest's words: `package.nls.json` in English, `package.nls.<lang>.json` for each translation. */
const nls = Object.fromEntries(
	readdirSync(new URL('..', import.meta.url))
		.filter((f) => /^package\.nls(\.[a-z-]+)?\.json$/.test(f))
		.map((f) => [f, JSON.parse(read(`../${f}`)) as Record<string, string>])
);
const english = nls['package.nls.json'];
/** Turns `%key%` into its English words; anything else stays as it is. */
const inEnglish = (s: string) =>
	s.replace(/^%(.+)%$/, (_, k: string) => english[k] ?? s);
const hostBuild = read('../vite.host.config.ts');

const declaredCommands = manifest.contributes.commands.map((c) => c.command);
const settings = manifest.contributes.configuration.properties;

/** Reads the literal a call passes: `'a'` → a, `true` → true. */
const literal = (source: string) =>
	JSON.parse(source.replace(/^'(.*)'$/, '"$1"')) as unknown;

describe('commands', () => {
	it('are the ones the extension registers', () => {
		const registered = [...host.matchAll(/registerCommand\(\s*'([^']+)'/g)].map(
			(m) => m[1]
		);
		expect(registered.sort()).toEqual([...declaredCommands].sort());
	});

	it('in menus are declared', () => {
		const referenced = Object.values(manifest.contributes.menus)
			.flat()
			.map((m) => m.command);
		expect(referenced.filter((c) => !declaredCommands.includes(c))).toEqual([]);
	});
});

describe('settings', () => {
	/** Lists each `getConfiguration('arbitraryUi').get('key', fallback)` in the host. */
	const reads = [
		...host.matchAll(
			/getConfiguration\('arbitraryUi'\)\s*\.get(?:<[^>]*>)?\(\s*'([^']+)',\s*([^)]+?)\s*\)/g
		)
	].map((m) => ({ key: `arbitraryUi.${m[1]}`, fallback: literal(m[2]) }));

	it('are the ones the extension reads', () => {
		const keys = new Set(reads.map((r) => r.key));
		expect([...keys].sort()).toEqual(Object.keys(settings).sort());
	});

	it("fall back in code to package.json's defaults", () => {
		for (const { key, fallback } of reads)
			expect(fallback, key).toEqual(settings[key].default);
	});

	it('that the extension watches exist', () => {
		const watched = [
			...host.matchAll(/affectsConfiguration\('([^']+)'\)/g)
		].map((m) => m[1]);
		expect(watched.filter((k) => !(k in settings))).toEqual([]);
	});

	it('that the preview writes exist, and are watched: open previews follow the change', () => {
		const written = [
			...host.matchAll(
				/getConfiguration\('arbitraryUi'\)\s*\.update\(\s*'([^']+)'/g
			)
		].map((m) => `arbitraryUi.${m[1]}`);
		expect(written.length).toBeGreaterThan(0);
		for (const key of written) {
			expect(settings, key).toHaveProperty([key]);
			expect(host, key).toContain(`affectsConfiguration('${key}')`);
		}
	});

	it('default to one of their own values, of their type', () => {
		for (const [key, s] of Object.entries(settings)) {
			expect(Array.isArray(s.default) ? 'array' : typeof s.default, key).toBe(
				s.type
			);
			if (s.enum) expect(s.enum, key).toContain(s.default);
			if (s.enumItemLabels)
				expect(s.enumItemLabels.length, key).toBe(s.enum?.length);
		}
	});

	it("arbitraryUi.theme offers the viewer's built-in themes, by their names", () => {
		const setting = settings['arbitraryUi.theme'];
		const offered = (setting.enum as string[])
			.map((id, i) => [id, inEnglish(setting.enumItemLabels![i])])
			.sort();
		expect(offered).toEqual(
			builtInThemes.map((t) => [builtInName(t), t.name]).sort()
		);
	});

	it('arbitraryUi.theme says what each theme meets, as its badges claim', () => {
		const setting = settings['arbitraryUi.theme'];
		const KEYS: Record<string, string> = {
			'': '%config.theme.meetsNone%',
			'aa-contrast': '%config.theme.meetsAa%',
			'aa-contrast color-vision': '%config.theme.meetsBoth%'
		};
		(setting.enum as string[]).forEach((id, i) =>
			expect(setting.enumDescriptions?.[i], id).toBe(
				KEYS[badgesOf(builtInTheme(id)!).join(' ')]
			)
		);
	});
});

const CHECK_TRANSLATIONS = import.meta.env.VITE_CHECK_TRANSLATIONS === '1';

describe('package.nls files', () => {
	it('word every %key% package.json names', () => {
		const keys = [...read('../package.json').matchAll(/"%([^"%]+)%"/g)].map(
			(m) => m[1]
		);
		expect(keys.length).toBeGreaterThan(0);
		const checked = CHECK_TRANSLATIONS
			? Object.entries(nls)
			: [['package.nls.json', english] as const];
		for (const [file, words] of checked)
			expect(
				keys.filter((k) => !words[k]?.trim()),
				file
			).toEqual([]);
		expect(Object.keys(english).filter((k) => !keys.includes(k))).toEqual([]);
	});

	if (CHECK_TRANSLATIONS) {
		it('have the same keys', () => {
			for (const [file, words] of Object.entries(nls))
				expect(Object.keys(words).sort(), file).toEqual(
					Object.keys(english).sort()
				);
		});

		it("are one per language the viewer's words come in", () => {
			expect(Object.keys(nls).sort()).toEqual(
				[...LANGUAGES]
					.map((l) =>
						l === SOURCE ? 'package.nls.json' : `package.nls.${l}.json`
					)
					.sort()
			);
		});
	}
});

describe("the host's messages", () => {
	/** Lists each `vscode.l10n.t('…')` message in the host, as written. */
	const calls = [
		...host.matchAll(/l10n\.t\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)
	];
	const messages = calls.map((m) => m[2].replace(/\\(.)/g, '$1'));
	/** Reads `l10n/bundle.l10n.json` in English, `bundle.l10n.<lang>.json` for each translation. */
	const bundles = Object.fromEntries(
		readdirSync(new URL('../l10n', import.meta.url))
			.filter((f) => /^bundle\.l10n(\.[a-z-]+)?\.json$/.test(f))
			.map((f) => [
				f,
				JSON.parse(read(`../l10n/${f}`)) as Record<string, string>
			])
	);
	const placeholders = (s: string) =>
		[...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

	it('are written out where they are translated', () => {
		expect(calls.length).toBe(host.split('l10n.t(').length - 1);
		expect(messages.length).toBeGreaterThan(0);
	});

	it('are each in every bundle, with the same placeholders, and no others', () => {
		const checked = CHECK_TRANSLATIONS
			? Object.entries(bundles)
			: [['bundle.l10n.json', bundles['bundle.l10n.json']] as const];
		for (const [file, bundle] of checked) {
			expect(Object.keys(bundle).sort(), file).toEqual(
				[...new Set(messages)].sort()
			);
			for (const [message, words] of Object.entries(bundle))
				expect(placeholders(words), `${file}: ${message}`).toEqual(
					placeholders(message)
				);
		}
	});

	if (CHECK_TRANSLATIONS)
		it("are one bundle per language the viewer's words come in", () => {
			expect(manifest.l10n).toBe('./l10n');
			expect(Object.keys(bundles).sort()).toEqual(
				[...LANGUAGES]
					.map((l) =>
						l === SOURCE ? 'bundle.l10n.json' : `bundle.l10n.${l}.json`
					)
					.sort()
			);
		});
});

describe('Open Preview to the Side', () => {
	/**
	 * Lists names to try the menus' file patterns on: every kind of data the app reads, the files
	 * beside data that aren't data, and the plugins' file types.
	 */
	const names = [
		...Object.values(pickerTypes()).flat(),
		...['txt', 'css', 'svg', 'ts'],
		...vscodeCore.flatMap((p) => p.files ?? []).flatMap((f) => f.extensions)
	]
		.flatMap((ext) => {
			const e = ext.replace(/^\./, '');
			return [`orders.${e}`, `Orders.${e.toUpperCase()}`];
		})
		.concat([
			'orders.aui.json',
			'Orders.AUI.json',
			'aui.json',
			'kauai.json',
			'shipping-labels.json',
			'orders.schema.json',
			'orders.theme.css',
			'cs.ui.yaml',
			'pt-BR.ui.json',
			'orders.ui.json',
			'package.json'
		]);

	/** Tells whether the preview shows a file: data, read as text. Kinds read from their bytes don't open here. */
	const previewable = (name: string) =>
		isDataFile(name) && !fileTypeOf(name)?.document;

	/** Gives the `resourceFilename =~ /…/` of a menu item's `when`, as a RegExp. */
	const pattern = (item: MenuItem) => {
		const m = /resourceFilename =~ \/(.+)\/([a-z]*)/.exec(item.when ?? '');
		if (!m) throw new Error(`no file name pattern in ${item.when}`);
		return new RegExp(m[1], m[2]);
	};
	const item = (menu: string) =>
		manifest.contributes.menus[menu].find(
			(m) => m.command === 'arbitraryUi.openPreview'
		)!;

	it('is offered in the Explorer on what the preview shows', () => {
		const re = pattern(item('explorer/context'));
		expect(names.filter((n) => re.test(n) !== previewable(n))).toEqual([]);
	});

	// Markdown files have VS Code's own preview button there.
	it("is offered in the editor's title on the same, but markdown", () => {
		const re = pattern(item('editor/title'));
		const markdown = /\.(md|markdown)$/i;
		expect(
			names.filter((n) => re.test(n) !== (previewable(n) && !markdown.test(n)))
		).toEqual([]);
	});

	// A key takes no room, so markdown gets it too, as in the Explorer.
	it('opens on Ctrl+K A from an editor on what the preview shows', () => {
		const [key] = manifest.contributes.keybindings.filter(
			(k) => k.command === 'arbitraryUi.openPreview'
		);
		expect([key.key, key.mac]).toEqual(['ctrl+k a', 'cmd+k a']);
		expect(key.when).toMatch(/^editorTextFocus && /);
		const re = pattern(key);
		expect(names.filter((n) => re.test(n) !== previewable(n))).toEqual([]);
	});
});

describe('the editors in Open With…', () => {
	const editors = manifest.contributes.customEditors;
	const named = (constant: string) => {
		const viewType = new RegExp(`const ${constant} = '([^']+)'`).exec(
			host
		)?.[1];
		return editors.find((e) => e.viewType === viewType);
	};
	const patterns = (editor: { selector: { filenamePattern: string }[] }) =>
		editor.selector.map((s) => s.filenamePattern).sort();

	it('are the three the extension registers, offered and never the default', () => {
		expect(editors).toHaveLength(3);
		expect(named('EDITOR_TYPE')).toBeDefined();
		expect(named('TEXT_EDITOR_TYPE')).toBeDefined();
		expect(named('LARGE_TEXT_EDITOR_TYPE')).toBeDefined();
		for (const editor of editors) expect(editor.priority).toBe('option');
	});

	// Not videos: the webview gets a file as one message, and a video is gigabytes.
	it('one opens each kind of file a shipped plugin reads from its bytes, but videos, and nothing else', () => {
		const byBytes = vscodeCore
			.flatMap((p) => p.files ?? [])
			.filter((f) => f.document && !f.mime.startsWith('video/'))
			.flatMap((f) => f.extensions);
		expect(patterns(named('EDITOR_TYPE')!)).toEqual(
			byBytes.map((e) => `*${e}`).sort()
		);
	});

	// VS Code shows a PDF in its own preview, from the Explorer and from a link in ours.
	it('none claims a PDF, nor does the extension count one as data', () => {
		for (const editor of editors)
			expect(patterns(editor)).not.toContain('*.pdf');
		expect(
			vscodeCore.flatMap((p) => p.files ?? []).flatMap((f) => f.extensions)
		).not.toContain('.pdf');
		expect(isDataFile('manual.pdf')).toBe(false);
	});

	// Markdown sits beside VS Code's own preview in Open With…, and a CSV or TSV file beside the table
	// editors other extensions add: a table is what such a file is opened to see, and its cells are
	// changed in place, unsaved until Ctrl+S, as in any text editor. Other text data stays a text
	// editor with the preview beside it.
	it('another holds the text of markdown, CSV and TSV, and nothing else', () => {
		expect(patterns(named('TEXT_EDITOR_TYPE')!)).toEqual([
			'*.csv',
			'*.markdown',
			'*.md',
			'*.tsv'
		]);
	});

	// VS Code gives no extension the text of a file past 50 MB, so the text editor can't open one:
	// the same files open from their bytes too, under a name of their own.
	it('the third opens those same files from their bytes, named apart', () => {
		const large = named('LARGE_TEXT_EDITOR_TYPE')!;
		expect(patterns(large)).toEqual(patterns(named('TEXT_EDITOR_TYPE')!));
		expect(large.displayName).not.toBe(named('TEXT_EDITOR_TYPE')!.displayName);
	});
});

describe('menu items', () => {
	// Context menus show no category: the title alone tells them from VS Code's own previews.
	it('name Arbitrary UI in every language', () => {
		const titles = manifest.contributes.commands.map((c) => c.title);
		for (const [file, words] of Object.entries(nls))
			for (const title of titles)
				expect(
					title.replace(/^%(.+)%$/, (_, k: string) => words[k]),
					file
				).toContain('Arbitrary UI');
	});
});

describe('build output', () => {
	it("is where package.json's main points", () => {
		// `nodeBundle` writes into the app's `build/`.
		expect(manifest.main).toBe(
			`./build/${/nodeBundle\(\{[^}]*fileName: '([^']+)'/s.exec(hostBuild)?.[1]}`
		);
	});

	it('holds the options schema aui files are checked against, on the names core reads as aui files', () => {
		const emitted = /fileName: '([^']+\.schema\.json)'/.exec(hostBuild)?.[1];
		const [validation] = manifest.contributes.jsonValidation;
		expect(manifest.contributes.jsonValidation).toHaveLength(1);
		expect(validation.url).toBe(`./build/${emitted}`);
		// VS Code matches a fileMatch glob against the file's name, ignoring case.
		const globs = validation.fileMatch.map(
			(g) =>
				new RegExp(`^${g.replaceAll('.', '\\.').replaceAll('*', '.*')}$`, 'i')
		);
		const names = [
			'orders.aui.json',
			'Orders.AUI.json',
			'aui.json',
			'kauai.json',
			'orders.json',
			'orders.schema.json',
			'aui.yaml'
		];
		expect(
			names.filter((n) => globs.some((g) => g.test(n)) !== isAuiFile(n))
		).toEqual([]);
	});

	it('activates on the panels and the editor the extension opens, and on CSV and TSV text', () => {
		const viewType = /const VIEW_TYPE = '([^']+)'/.exec(host)?.[1];
		const editorType = /const EDITOR_TYPE = '([^']+)'/.exec(host)?.[1];
		// A panel restored after a restart needs its event listed; VS Code (1.74 on) makes the
		// editor's own from contributes.customEditors. A CSV or TSV file's text starts it too: its
		// columns are colored in VS Code's own editor (column-colors.ts), and the languages are ours.
		expect(manifest.activationEvents).toEqual([
			`onWebviewPanel:${viewType}`,
			'onLanguage:csv',
			'onLanguage:tsv'
		]);
		expect(manifest.contributes.languages.map((l) => l.id)).toEqual([
			'csv',
			'tsv'
		]);
		expect(
			manifest.contributes.customEditors.map(
				(e: { viewType: string }) => e.viewType
			)
		).toContain(editorType);
	});

	it("ships the words: package.nls files and the host's message bundles", () => {
		expect(read('../.vscodeignore').split(/\r?\n/)).toEqual(
			expect.arrayContaining(['!package.nls*.json', '!l10n/**'])
		);
	});

	it('ships an icon that is there', () => {
		expect(readdirSync(new URL('..', import.meta.url))).toContain(
			manifest.icon
		);
	});
});

describe('engines.vscode', () => {
	it('is no older than the API the code is typed against', () => {
		const types = (
			JSON.parse(read('../package.json')) as {
				devDependencies: Record<string, string>;
			}
		).devDependencies['@types/vscode'];
		const floor = manifest.engines.vscode.replace(/^\^/, '');
		const minor = (v: string) => v.split('.').slice(0, 2).map(Number);
		const [tMajor, tMinor] = minor(types);
		const [fMajor, fMinor] = minor(floor);
		expect(tMajor * 1000 + tMinor).toBeLessThanOrEqual(fMajor * 1000 + fMinor);
	});
});
