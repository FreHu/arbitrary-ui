/** Runs the UI tests in ui-tests/ (Swift, XCUITest) on the simulator, and reads how each ended. */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { simctl } from './simulator.ts';
import type { Result } from './summary.ts';

/** Names each test as the summary says it; `paste` marks the ones that need the Paste tile. */
export const UI_TESTS: Record<string, { name: string; paste?: true }> = {
	testFingerSortsATable: { name: 'Finger: a tap on a heading sorts' },
	testFingerScrollsAWideTable: { name: 'Finger: swipes scroll a wide table' },
	testPagesInSafari: {
		name: 'Finger: exported pages in Safari show their data once, a damaged one too'
	},
	testAppOpensAnExample: { name: 'Finger: the app opens an example' },
	testClipboardPage: {
		name: 'Safari’s Paste bubble, on a page that only reads the clipboard'
	},
	testPasteIntoAField: { name: 'Safari offers Paste in a field' },
	testPasteBubble: {
		name: 'Paste: a tap in Safari’s bubble opens the text',
		paste: true
	},
	testPasteBubbleDismissed: {
		name: 'Paste: the bubble dismissed, the field takes the text',
		paste: true
	},
	testPastedTokenIsGone: {
		name: 'Paste: nothing of a pasted token is there after a reload',
		paste: true
	},
	testFilesAppTable: { name: 'Files app: an exported table shows its data' },
	testFilesAppReport: {
		name: 'Files app: an exported report shows its text and the figures of its chart'
	},
	testFilesAppComparison: {
		name: 'Files app: an exported comparison shows what differs'
	},
	testFilesAppManyRows: {
		name: 'Files app: an exported page of 10,000 rows shows the first, and scrolls sideways'
	},
	testFilesAppDamagedPage: {
		name: 'Files app: a page cut in half still shows its data'
	},
	testFilesAppPlainPage: { name: 'Files app: previews a page of plain HTML' },
	testFilesAppNoscriptPage: {
		name: 'Files app: previews a table kept in <noscript>'
	}
};

/** Sets how long the build and the tests may take together. */
const TIME_LIMIT = 50 * 60_000;

interface Run {
	udid: string;
	pages: string;
	app: string;
	/** Takes the pictures and the notes. */
	out: string;
	/** Says whether this version's Home has a Paste tile. */
	canPaste: boolean;
}

export async function runUiTests(run: Run): Promise<Result[]> {
	const project = join(import.meta.dirname, 'ui-tests', 'Phone.xcodeproj');
	const skipped = run.canPaste
		? []
		: Object.keys(UI_TESTS).filter((id) => UI_TESTS[id].paste);
	const { log, code } = await xcodebuild(
		['test', '-project', project, '-scheme', 'PhoneTests']
			.concat('-destination', `platform=iOS Simulator,id=${run.udid}`)
			.concat('-parallel-testing-enabled', 'NO')
			// One that hangs ends there, and the others still run.
			.concat('-test-timeouts-enabled', 'YES')
			.concat('-maximum-test-execution-time-allowance', '600')
			.concat(skipped.map((id) => `-skip-testing:PhoneTests/PhoneTests/${id}`)),
		// xcodebuild hands what starts with TEST_RUNNER_ to the tests, without that start.
		{
			TEST_RUNNER_PAGES: run.pages,
			TEST_RUNNER_APP: run.app,
			TEST_RUNNER_OUT: run.out
		}
	);
	const results = Object.entries(UI_TESTS).map(([id, { name }]): Result => {
		if (skipped.includes(id))
			return {
				name,
				outcome: 'not tried',
				note: 'this version has no Paste tile'
			};
		const file = join(run.out, `${id}.note.txt`);
		const note = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
		return { name, note, ...outcomeOf(id, log) };
	});
	// A build that fails runs no test, and a crash ends them early: neither may pass for a green run.
	if (code !== 0 && !results.some((r) => r.outcome === 'failed'))
		results.push({
			name: 'The UI tests run to their end',
			outcome: 'failed',
			note: `xcodebuild ended with ${code ?? 'a timeout'}: see the log`
		});
	return results;
}

/** Reads from xcodebuild's log how the test `id` ended, and why where it failed. */
export function outcomeOf(
	id: string,
	log: string
): Pick<Result, 'outcome' | 'note'> {
	const ended = log.match(
		new RegExp(`^Test Case '-\\[\\S+ ${id}\\]' (passed|failed|skipped)`, 'm')
	)?.[1];
	if (ended === 'passed') return { outcome: 'passed' };
	if (ended === 'skipped') return { outcome: 'not tried' };
	const why = log.match(
		new RegExp(`error: -\\[\\S+ ${id}\\] : (.*)$`, 'm')
	)?.[1];
	if (ended === 'failed' || why) return { outcome: 'failed', note: why };
	return {
		outcome: 'not tried',
		note: 'the tests ended before it: see the log'
	};
}

async function xcodebuild(args: string[], env: Record<string, string>) {
	const child = spawn('xcodebuild', args, {
		env: { ...process.env, ...env },
		stdio: ['ignore', 'pipe', 'inherit'],
		timeout: TIME_LIMIT
	});
	let log = '';
	child.stdout.setEncoding('utf8').on('data', (text: string) => {
		log += text;
		process.stdout.write(text);
	});
	const code = await new Promise<number | null>((resolve, reject) => {
		child.once('error', reject);
		child.once('close', resolve);
	});
	return { log, code };
}

/** Puts `text` on the phone's clipboard, and says whether it is there. */
export async function fillClipboard(udid: string, text: string) {
	const child = spawn('xcrun', ['simctl', 'pbcopy', udid], {
		stdio: ['pipe', 'inherit', 'inherit'],
		timeout: 60_000
	});
	child.stdin.end(text);
	await new Promise((resolve, reject) => {
		child.once('error', reject);
		child.once('close', resolve);
	});
	return (await simctl(['pbpaste', udid])).trim() === text;
}

const LOCAL = 'group.com.apple.FileProvider.LocalStorage';

/**
 * Puts files under "On My iPhone" in the Files app. simctl has no command for it: the folder is
 * found through the app's groups, which exist once it has run.
 */
export async function putInFiles(udid: string, files: string[]) {
	const app = 'com.apple.DocumentsApp';
	await simctl(['launch', udid, app]);
	const groups = await simctl(['get_app_container', udid, app, 'groups']);
	const folder = groups
		.split('\n')
		.find((line) => line.startsWith(LOCAL))
		?.slice(LOCAL.length)
		.trim();
	if (!folder) throw new Error(`The Files app has no ${LOCAL}:\n${groups}`);
	const storage = join(folder, 'File Provider Storage');
	// The app makes it some time after its first start.
	for (
		const end = Date.now() + 120_000;
		!existsSync(storage);
		await sleep(1000)
	)
		if (Date.now() > end) throw new Error(`The Files app made no ${storage}`);
	for (const file of files) copyFileSync(file, join(storage, basename(file)));
	await simctl(['terminate', udid, app]);
}
