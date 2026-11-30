/**
 * Shows which Svelte components and reactive values do the work in one step a reader takes: the
 * components that re-rendered and how often, and the components holding the most $state, $derived
 * and $effect. Reads them from Svelte DevTools on the dev server (@sveltejs/vite-devtools-svelte),
 * in a Chromium of its own, so no other tab's numbers mix in. Each run gets a fresh page, and the
 * runs are compared: a count that differs between runs is marked.
 *
 * Pairs with measure-*.ts, which time a step: this says which components a slow step updates.
 * Render times from DevTools leave out layout, paint and effects, so it prints counts, not times.
 *
 *   node scripts/svelte-trace.ts                     (lists the scenarios)
 *   node scripts/svelte-trace.ts <scenario> [runs]   (dev server; default 3 runs)
 *
 * A scenario is a page to set up and the step to trace. Add one to SCENARIOS below.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright';
import {
	APP_URL,
	loadExample,
	newAppPage,
	painted,
	tableShown,
	withBrowser
} from './lib/app.ts';
import { median } from './lib/stats.ts';

interface Scenario {
	/** Says what the step is, for the list of scenarios. */
	about: string;
	/** Gets the page to where the step starts. Nothing it does is counted. */
	setUp: (page: Page) => Promise<void>;
	/** Takes the step. Everything it renders is counted. */
	step: (page: Page) => Promise<void>;
}

/** Shows an example table and waits until it is on the page with all its rows counted. */
async function showTable(page: Page, example: string, rows: number) {
	await loadExample(page, example);
	await tableShown(page, rows);
}

const HUGE = ['huge-table', 100_000] as const;
const LARGE = ['large-table', 2_000] as const;

const SCENARIOS: Record<string, Scenario> = {
	'sort-huge': {
		about: 'Huge table: sort by Order Number',
		setUp: (page) => showTable(page, ...HUGE),
		step: (page) =>
			page.locator('th button:has-text("Order Number")').first().click()
	},
	'open-huge': {
		about: 'Large table shown, then Huge table opened in its place',
		setUp: (page) => showTable(page, ...LARGE),
		step: (page) => showTable(page, ...HUGE)
	},
	'find-huge': {
		about: 'Huge table: type "Paid" into the find box',
		setUp: (page) => showTable(page, ...HUGE),
		step: (page) => page.getByRole('searchbox').first().fill('Paid')
	}
};

interface ServerEntry {
	url: string;
	token: string;
}

/** Finds the token of the dev server APP_URL points to, from the plugin's list of servers. */
function devServer(): ServerEntry {
	// Where the plugin writes it: its own variable, else the cache folder (LOCALAPPDATA on Windows).
	const { VITE_DEVTOOLS_SVELTE_REGISTRY, XDG_CACHE_HOME, LOCALAPPDATA } =
		process.env;
	const cache =
		XDG_CACHE_HOME
		?? (process.platform === 'win32' ? LOCALAPPDATA : undefined)
		?? join(homedir(), '.cache');
	const dir =
		VITE_DEVTOOLS_SVELTE_REGISTRY
		?? join(cache, 'vite-devtools-svelte', 'servers');
	const port = new URL(APP_URL).port;
	let names: string[] = [];
	try {
		names = readdirSync(dir).filter((n) => n.endsWith('.json'));
	} catch {
		// No server has registered yet: the message below says what to do.
	}
	for (const name of names) {
		const entry = JSON.parse(
			readFileSync(join(dir, name), 'utf8')
		) as ServerEntry;
		if (new URL(entry.url).port === port) return entry;
	}
	throw new Error(
		`No dev server with Svelte DevTools on port ${port}: start it with \`npm run dev\`.`
	);
}

/** Calls one of the DevTools MCP tools on the dev server and returns its parsed answer. */
async function tool<T>(
	server: ServerEntry,
	name: string,
	args: Record<string, unknown> = {}
): Promise<T> {
	const res = await fetch(server.url, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': '2025-06-18',
			'x-svelte-devtools-token': server.token
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name, arguments: args }
		}),
		signal: AbortSignal.timeout(60_000)
	});
	if (!res.ok)
		throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
	const message = (await res.json()) as {
		error?: { message: string };
		result?: { isError?: boolean; content: { text: string }[] };
	};
	const text = message.result?.content[0]?.text ?? '';
	if (message.error || message.result?.isError)
		throw new Error(`${name}: ${message.error?.message ?? text}`);
	return JSON.parse(text) as T;
}

interface SessionDelta {
	components: { name: string; file: string; renderCountDelta: number }[];
}

interface ReactiveSummary {
	epoch: string;
	rows: {
		file: string;
		nodes: { state: number; derived: number; effect: number };
		kind?: string;
	}[];
}

/** Reads which epoch (page load) the page's DevTools runtime reports as its own. */
const ownEpoch = (page: Page) =>
	page.evaluate(
		() =>
			(window as unknown as { __SVELTE_DEVTOOLS__?: { _epoch?: string } })
				.__SVELTE_DEVTOOLS__?._epoch
	);

/** Fails when the dev server answers from another tab than the script's own page. */
async function checkOwnTab(server: ServerEntry, page: Page) {
	const mine = await ownEpoch(page);
	const { epoch } = await tool<{ epoch: string }>(
		server,
		'get_live_components',
		{
			includeMeta: true,
			limit: 1
		}
	);
	if (!mine || epoch !== mine)
		throw new Error(
			`The dev server answered from another tab (epoch ${epoch}, this page's is ${mine}). `
				+ 'Close the other tabs on the dev server and run again.'
		);
}

/** Sums one run's re-renders per component file: how many instances rendered, how many times. */
function rendersByFile(delta: SessionDelta) {
	const byFile = new Map<string, { instances: number; renders: number }>();
	for (const c of delta.components) {
		if (c.renderCountDelta <= 0) continue;
		const row = byFile.get(c.file) ?? { instances: 0, renders: 0 };
		row.instances++;
		row.renders += c.renderCountDelta;
		byFile.set(c.file, row);
	}
	return byFile;
}

interface LiveComponents {
	truncated: boolean;
	components: { id: number; file: string }[];
}

/** Lists the mounted component instances: id → file. */
async function liveComponents(server: ServerEntry) {
	const live = await tool<LiveComponents>(server, 'get_live_components', {
		includeMeta: true,
		limit: 50_000
	});
	if (live.truncated)
		console.warn('More than 50,000 components: mounts are undercounted.');
	return new Map(live.components.map((c) => [c.id, c.file]));
}

/** Counts per file the instances in `after` that `before` lacks. */
function added(before: Map<number, string>, after: Map<number, string>) {
	const byFile = new Map<string, number>();
	for (const [id, file] of after)
		if (!before.has(id)) byFile.set(file, (byFile.get(file) ?? 0) + 1);
	return byFile;
}

/** Shortens a component's path to the part under the repo's packages or apps. */
const shortFile = (file: string) =>
	file.replace(/^.*?\/(packages|apps)\//, '').replace(/^~icons\//, 'icons/');

/** Traces one run: a fresh page, set up, then the step inside a DevTools session. */
async function traceRun(server: ServerEntry, scenario: Scenario, page: Page) {
	await page.getByRole('heading', { name: 'Arbitrary UI' }).waitFor();
	await scenario.setUp(page);
	await painted(page);
	await checkOwnTab(server, page);
	const before = await liveComponents(server);
	await tool(server, 'start_session', { label: 'svelte-trace' });
	await scenario.step(page);
	await painted(page);
	// DevTools batches render counts and the component list on a timer: give the last batch time
	// to arrive.
	await page.waitForTimeout(500);
	const delta = await tool<{ delta: SessionDelta }>(server, 'end_session', {
		keep: 'discard'
	});
	const after = await liveComponents(server);
	await checkOwnTab(server, page);
	const summary = await tool<ReactiveSummary>(server, 'get_reactive_summary', {
		topK: 8
	});
	return {
		renders: rendersByFile(delta.delta),
		mounted: added(before, after),
		destroyed: added(after, before),
		summary
	};
}

const [name, runsArg] = process.argv.slice(2);
const scenario = name ? SCENARIOS[name] : undefined;
if (!scenario) {
	console.log('Scenarios:');
	for (const [id, s] of Object.entries(SCENARIOS))
		console.log(`  ${id.padEnd(12)} ${s.about}`);
	process.exit(name ? 1 : 0);
}
const runs = Number(runsArg ?? 3);
const server = devServer();

const results = await withBrowser(async (browser) => {
	const out = [];
	for (let i = 0; i < runs; i++) {
		const page = await newAppPage(browser);
		out.push(await traceRun(server, scenario, page));
		await page.close();
	}
	return out;
});

console.log(`${scenario.about}, ${runs} runs\n`);
console.log(
	'Re-rendered in the step (median over runs; * = differs between runs):'
);
const files = new Set(results.flatMap((r) => [...r.renders.keys()]));
const rows = [...files].map((file) => {
	const per = results.map(
		(r) => r.renders.get(file) ?? { instances: 0, renders: 0 }
	);
	const instances = median(per.map((p) => p.instances));
	const renders = median(per.map((p) => p.renders));
	const varies =
		new Set(per.map((p) => `${p.instances}/${p.renders}`)).size > 1;
	return { file, instances, renders, varies };
});
rows.sort((a, b) => b.renders - a.renders);
console.log('  instances  renders  per instance  component');
for (const r of rows)
	console.log(
		`  ${String(r.instances).padStart(9)}  ${String(r.renders).padStart(7)}  ${(r.renders / Math.max(r.instances, 1)).toFixed(1).padStart(12)}  ${shortFile(r.file)}${r.varies ? ' *' : ''}`
	);

for (const [title, pick] of [
	['Mounted in the step', (r: (typeof results)[number]) => r.mounted],
	['Destroyed in the step', (r: (typeof results)[number]) => r.destroyed]
] as const) {
	const counts = new Set(results.flatMap((r) => [...pick(r).keys()]));
	if (counts.size === 0) continue;
	console.log(`\n${title} (median over runs; * = differs between runs):`);
	console.log('  instances  component');
	const lines = [...counts].map((file) => {
		const per = results.map((r) => pick(r).get(file) ?? 0);
		return { file, n: median(per), varies: new Set(per).size > 1 };
	});
	lines.sort((a, b) => b.n - a.n);
	for (const l of lines.slice(0, 15))
		console.log(
			`  ${String(l.n).padStart(9)}  ${shortFile(l.file)}${l.varies ? ' *' : ''}`
		);
	if (lines.length > 15)
		console.log(`  … and ${lines.length - 15} more components`);
}

// The summary ranks the busiest instances; several of one component add up into one line.
const held = new Map<
	string,
	{ instances: number; state: number; derived: number; effect: number }
>();
for (const r of results.at(-1)?.summary.rows ?? []) {
	const key = `${shortFile(r.file)}${r.kind === 'module' ? ' (module)' : ''}`;
	const row = held.get(key) ?? {
		instances: 0,
		state: 0,
		derived: 0,
		effect: 0
	};
	row.instances++;
	row.state += r.nodes.state;
	row.derived += r.nodes.derived;
	row.effect += r.nodes.effect;
	held.set(key, row);
}
console.log(
	'\nReactive values held by the busiest instances, after the step (last run):'
);
console.log('  instances  state  derived  effect  component');
for (const [key, r] of held)
	console.log(
		`  ${String(r.instances).padStart(9)}  ${String(r.state).padStart(5)}  ${String(r.derived).padStart(7)}  ${String(r.effect).padStart(6)}  ${key}`
	);
