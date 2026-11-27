import { isPlainObject, messageOf } from '@arbitrary-ui/core/infer/guards';
import { isPositional } from '@arbitrary-ui/core/infer/shape';
import { formatBytes } from '@arbitrary-ui/core/infer/bytes-and-rates';
import { siteOf } from '@arbitrary-ui/core/infer/links';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import type { ReadOptions } from '@arbitrary-ui/core/infer/csv';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import { stringify } from '@arbitrary-ui/core/infer/json';

export interface Capture {
	id: number;
	method: string;
	url: string;
	status: number;
	text: string;
	at: number;
	/** Counts how many times the page loaded this exact response. */
	count: number;
	/** Holds the file's name, for the page's own document, to read it as its kind where only a name tells (`.md`). */
	name?: string;
	/** Holds a response's content type: YAML is read as YAML only when its name or this says so. */
	type?: string;
	/** Holds what the list calls it, where the URL wouldn't tell entries apart: a query's key. */
	label?: string;
	/** Holds the list's tooltip in place of the URL: a query's whole key. */
	tooltip?: string;
	/** Marks text the person picked on the page from the right-click menu (pick.js), not a response. */
	picked?: boolean;
	/** Marks a pick from a code block or text box (PickedBlock's `code`). */
	code?: boolean;
}

/**
 * Describes what pick.js hands relay.js: the text of the selection or of the block clicked, and what the
 * list calls it (`pre`, `table#prices`, the selection's first words).
 */
export interface PickedBlock {
	text: string;
	label: string;
	/** Holds a file name where only a name tells how to read it: a table's cells, `table.tsv`. */
	name?: string;
	/** Marks text from a code block or text box: shown as code, spacing kept, when it isn't data. */
	code?: boolean;
}

/**
 * Describes what relay.js puts on its own window, in the extension's isolated world where the page's
 * scripts can't see it: how pick.js, put in by the same extension, reaches it.
 */
export interface RelayHandle {
	pick(block: PickedBlock): void;
	/** Tells watching panels that the page waits for a click on a block, or no longer does. */
	picking(on: boolean): void;
}

/** Starts the ids of picked blocks, counting down, far below the page's own entries. relay.js has the same. */
export const PICKED_IDS = -1_000_000;

/** Sets how many captures a panel keeps. relay.js keeps as many; capture.spec.ts checks it. */
export const KEEP = 40;

/**
 * Sets the size above which a response body, or a page shown as text, isn't captured. hook.js and relay.js
 * have the same; capture.spec.ts checks both.
 */
export const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Caps the bodies a list holds together: the oldest go first. A page polling a large,
 * changing response would otherwise keep KEEP of them. relay.js has the same.
 */
export const MAX_STORED = 32 * 1024 * 1024;

/**
 * Matches the content types whose responses are captured: JSON (`application/json`, `application/problem+json`)
 * and XML data (`application/xml`, `text/xml`, `application/rss+xml`), not a page's XHTML or an SVG
 * drawing. hook.js has the same; capture.spec.ts checks it.
 */
export const CAPTURED_TYPE =
	/\bjson\b|\+json|^(?:application|text)\/(?:xml|(?!xhtml\+|svg\+)[\w.-]+\+xml)\s*(?:;|$)/i;
export const isCaptured = (type?: string | null) =>
	CAPTURED_TYPE.test(type ?? '');

/**
 * Adds one more response to the list, newest last. A response the page loaded before, same
 * method, URL and body, moves to the end with its count raised instead of being listed twice:
 * pages poll. relay.js does the same in the page, in plain JavaScript; capture.spec.ts runs
 * both on the same responses.
 */
export function withCapture(
	list: Capture[],
	r: Omit<Capture, 'id' | 'count'>,
	nextId: () => number
): Capture[] {
	const same = list.find(
		(c) => c.method === r.method && c.url === r.url && c.text === r.text
	);
	const capture = same
		? {
				...same,
				status: r.status,
				at: r.at,
				count: same.count + 1
			}
		: {
				...r,
				id: nextId(),
				count: 1
			};
	return trimCaptures([...list.filter((c) => c !== same), capture]);
}

/** Keeps the newest KEEP, then drops the oldest while the bodies exceed MAX_STORED. relay.js trims the same. */
function trimCaptures(list: Capture[]): Capture[] {
	// The page's own entries aren't relay.js' to trim, and a page writes only so many.
	const own = list.filter(fromPage);
	const kept = list.filter((c) => !fromPage(c)).slice(-KEEP);
	let stored = kept.reduce((n, c) => n + c.text.length, 0);
	while (stored > MAX_STORED) stored -= kept.shift()!.text.length;
	return [...own, ...kept];
}

/** Describes a JSON response loaded while no panel watched the tab: what it was, not its body. */
export interface Missed {
	method: string;
	url: string;
	status: number;
	/** Holds the size, from `content-length` or the text, when known. */
	size?: number;
	at: number;
	count: number;
	/**
	 * Gives why it wasn't captured while a panel watched: over MAX_BYTES, or a body the page read as
	 * bytes (a blob, an array buffer). Unset: it loaded before a panel watched.
	 */
	why?: MissedWhy;
}

export type MissedWhy = 'tooLarge' | 'notText';

/** Adds one more response to the missed list; a repeat of method and URL counts up, newest last. */
export function withMissed(list: Missed[], r: Omit<Missed, 'count'>): Missed[] {
	const same = list.find((m) => m.method === r.method && m.url === r.url);
	const missed = { ...r, count: (same?.count ?? 0) + 1 };
	return [...list.filter((m) => m !== same), missed].slice(-KEEP);
}

/**
 * Adds a capture relay.js sent to the list a side panel holds: a repeat replaces its entry by id.
 * Trimmed as relay.js trims its own, so the two hold the same captures and ids.
 */
export function withRelayed(list: Capture[], capture: Capture): Capture[] {
	return trimCaptures([...list.filter((c) => c.id !== capture.id), capture]);
}

/**
 * Adds an entry relay.js sent to the missed list a side panel holds: it replaces the one for the
 * same method and URL, its count as relay.js counted it, and the list keeps KEEP as relay.js does.
 */
export function withRelayedMissed(list: Missed[], missed: Missed): Missed[] {
	return [
		...list.filter((m) => m.method !== missed.method || m.url !== missed.url),
		missed
	].slice(-KEEP);
}

/**
 * Describes the page itself, when the tab shows a file as text instead of an HTML page: `orders.json`
 * opened by its address. relay.js reads it from the tab as it is, for a panel that watches.
 */
export interface PageDocument {
	url: string;
	/** Holds the type as the browser has it (`document.contentType`): `text/plain`, `application/json`. */
	contentType: string;
	text: string;
	at: number;
}

/**
 * Matches the content types the browser shows as text and that may hold data: any `text/` but a page's own
 * (HTML, styles, scripts), and JSON, YAML and NDJSON under `application/`. relay.js has the same;
 * capture.spec.ts checks it.
 */
export const TEXT_DOCUMENT =
	/^text\/(?!html|css|javascript|ecmascript|xml)|\bjson\b|\+json|yaml|ndjson/i;

/** Matches the content types that say data by themselves, whatever the address ends in. */
const DATA_TYPE =
	/\bjson\b|\+json|yaml|ndjson|^text\/(csv|tab-separated-values)/i;

/** Holds the id of the page's own document in a panel's list: relay.js numbers responses from 0. */
export const DOCUMENT_ID = -1;

/** Takes the file name from a URL: `https://host/files/orders.json?v=2` → `orders.json`. */
function fileName(url: string): string {
	try {
		return decodeURIComponent(baseName(new URL(url).pathname));
	} catch {
		return '';
	}
}

/**
 * Makes the page's own document an entry in the list, when it is data: its content type says so, or
 * its name is a data file's. A plain-text page with no telling name isn't: the YAML reader takes
 * almost any text, so that it reads proves nothing.
 */
export function documentCapture(d: PageDocument): Capture | undefined {
	const name = fileName(d.url);
	if (!DATA_TYPE.test(d.contentType) && !isDataFile(name)) return undefined;
	return {
		id: DOCUMENT_ID,
		method: 'GET',
		url: d.url,
		status: 200,
		text: d.text,
		at: d.at,
		count: 1,
		name: name || undefined,
		type: d.contentType
	};
}

/**
 * Names the text the viewer reads: the capture's own name, or with `.yaml` after it when its content
 * type says YAML (`application/yaml`), which is read as YAML only by its name.
 */
function readName(c: Capture): string | undefined {
	if (!c.type || !/yaml/i.test(c.type)) return c.name;
	const name = c.name ?? fileName(c.url);
	return readerKindOf(name) === 'yaml' ? name : `${name || 'response'}.yaml`;
}

/**
 * Holds an HTML page's JSON `<script>` blocks, each as written with its attributes. relay.js reads them
 * from the tab, as it reads a file shown as text: a server-rendered page carries its data there.
 */
export interface PageScripts {
	url: string;
	scripts: PageScript[];
	at: number;
}

export interface PageScript {
	/** Holds the attributes as written: `type`, `id`, `data-url`… */
	attributes: Record<string, string>;
	text: string;
}

/** Holds the selector relay.js reads the blocks by; capture.spec.ts checks it has the same. */
export const SCRIPT_SELECTOR =
	'script[type="application/ld+json" i], script[type="application/json" i]';

/** Holds the id of the page's JSON-LD in a panel's list, beside DOCUMENT_ID. */
export const STRUCTURED_ID = -2;
/** Holds the id of Next.js' page state, `__NEXT_DATA__`. */
export const NEXT_DATA_ID = -3;
/** Starts the ids, counting down, for a page's other entries, in the order it wrote them. */
const PAGE_IDS = -10;

/** Tells whether an entry is one the page wrote into itself, not a response relay.js captured. */
const fromPage = (c: Capture) => c.id < 0;

/**
 * Makes the entries a page's JSON scripts give, leaving out any that don't parse:
 * - its JSON-LD (schema.org data for search engines), as one entry listed as `JSON-LD`;
 * - each response SvelteKit's server fetched for the page (`data-sveltekit-fetched`), as the
 *   response it was;
 * - Next.js' page state (`__NEXT_DATA__`) as one entry, and each query in a TanStack Query cache
 *   in it as its own, named by its key.
 */
export function pageCaptures(p: PageScripts): Capture[] {
	const type = (s: PageScript) => s.attributes.type?.toLowerCase();
	const out: Capture[] = [];
	const ld = structuredCapture(
		p,
		p.scripts.filter((s) => type(s) === 'application/ld+json')
	);
	if (ld) out.push(ld);
	let next = PAGE_IDS;
	const entry = (
		c: Pick<
			Capture,
			'method' | 'url' | 'status' | 'text' | 'label' | 'tooltip'
		>,
		id = next--
	) =>
		out.push({
			...c,
			id,
			at: p.at,
			count: 1
		});
	for (const s of p.scripts) {
		if (type(s) !== 'application/json') continue;
		if ('data-sveltekit-fetched' in s.attributes) {
			const r = svelteKitFetched(s, p.url);
			if (r) entry(r);
		} else if (s.attributes.id === '__NEXT_DATA__') {
			const state = parsed(s.text);
			if (state === undefined) continue;
			entry(
				{
					method: 'Next.js',
					url: p.url,
					status: 200,
					text: s.text.trim()
				},
				NEXT_DATA_ID
			);
			for (const q of tanstackQueries(state))
				entry({
					method: 'Query',
					url: p.url,
					status: 200,
					text: stringify(q.data),
					label: q.key,
					tooltip: q.full
				});
		}
	}
	return out;
}

function parsed(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

/**
 * Reads SvelteKit's copy of a fetch its server made for the page, `{ status, statusText, headers,
 * body }` with the body as text. A body written as base64 (`data-b64`) isn't data.
 */
function svelteKitFetched(
	s: PageScript,
	page: string
): Pick<Capture, 'method' | 'url' | 'status' | 'text'> | undefined {
	const r = parsed(s.text);
	const url = s.attributes['data-url'];
	if (
		!isPlainObject(r)
		|| typeof r.body !== 'string'
		|| !url
		|| 'data-b64' in s.attributes
	)
		return undefined;
	let full = url;
	try {
		full = new URL(url, page).href;
	} catch {
		// Kept as written.
	}
	return {
		method: 'GET',
		url: full,
		status: typeof r.status === 'number' ? r.status : 200,
		text: r.body
	};
}

/** Sets the length above which a query key's part shows as `{…}`, whole in the tooltip. */
const MAX_KEY_PART = 40;

/**
 * Lists the queries a TanStack Query cache carries into the page (`dehydrate()`, put in Next.js' props
 * or page props as `dehydratedState`): each key, short and written out whole, with its data.
 */
function tanstackQueries(
	state: unknown
): { key: string; full: string; data: unknown }[] {
	const props = isPlainObject(state) ? state.props : undefined;
	const holders = [props, isPlainObject(props) ? props.pageProps : undefined];
	return holders.flatMap((h) => {
		const d = isPlainObject(h) ? h.dehydratedState : undefined;
		const queries = isPlainObject(d) ? d.queries : undefined;
		if (!Array.isArray(queries)) return [];
		return queries.flatMap((q) => {
			if (!isPlainObject(q) || !Array.isArray(q.queryKey)) return [];
			const data = isPlainObject(q.state) ? q.state.data : undefined;
			if (data === undefined) return [];
			const written = (k: unknown) =>
				typeof k === 'string' ? k : JSON.stringify(k);
			// A part that is a whole request's variables (target.com's run to 1 KB) is too long to tell
			// entries apart by.
			const short = (k: unknown) => {
				const w = written(k);
				if (typeof k !== 'object' || k === null || w.length <= MAX_KEY_PART)
					return w;
				return Array.isArray(k) ? '[…]' : '{…}';
			};
			return [
				{
					key: q.queryKey.map(short).join(' '),
					full: q.queryKey.map(written).join(' '),
					data
				}
			];
		});
	});
}

/**
 * Makes the page's JSON-LD one entry, listed as `JSON-LD` where a response shows its method. One
 * block as written; several as one `@graph` of all their nodes, as a page's blocks are one
 * dataset, with the `@context` they share on top (a node whose block said another keeps its own).
 * A block that isn't JSON is left out; none left, no entry.
 */
function structuredCapture(
	p: PageScripts,
	blocks: PageScript[]
): Capture | undefined {
	const valid: { text: string; value: unknown }[] = [];
	for (const { text } of blocks) {
		const value = parsed(text);
		if (value !== undefined) valid.push({ text: text.trim(), value });
	}
	if (!valid.length) return undefined;
	return {
		id: STRUCTURED_ID,
		method: 'JSON-LD',
		url: p.url,
		status: 200,
		text:
			valid.length === 1
				? valid[0].text
				: stringify(oneGraph(valid.map((b) => b.value)), 2),
		at: p.at,
		count: 1
	};
}

/** Lists a block's nodes: its `@graph`, the list it is, or itself. */
function nodesOf(block: unknown): unknown[] {
	if (Array.isArray(block)) return block;
	if (isPlainObject(block) && Array.isArray(block['@graph']))
		return block['@graph'];
	return [block];
}

/** Joins blocks into one `{ "@context", "@graph" }`: each block's nodes, in order. */
function oneGraph(blocks: unknown[]): Record<string, unknown> {
	const contexts = blocks.map((b) =>
		isPlainObject(b) ? b['@context'] : undefined
	);
	const shared = contexts.find((c) => c !== undefined);
	const sameContext = (c: unknown) =>
		c === undefined || JSON.stringify(c) === JSON.stringify(shared);
	const nodes = blocks.flatMap((b, i) => {
		const own = contexts[i];
		return nodesOf(b).map((n) => {
			if (!isPlainObject(n)) return n;
			const { '@context': inner, ...rest } = n;
			const context = inner ?? own;
			return sameContext(context) ? rest : { '@context': context, ...rest };
		});
	});
	return shared === undefined
		? { '@graph': nodes }
		: { '@context': shared, '@graph': nodes };
}

/**
 * Describes what hook.js (in the page's world) and relay.js (the extension's) say to each other with
 * window.postMessage. Both are plain scripts, checked against these by their JSDoc.
 */
export type PageMessage =
	| ({ arbitraryUi: 'capture' } & CapturedResponse)
	| ({ arbitraryUi: 'missed' } & MissedResponse)
	| { arbitraryUi: 'watch'; on: boolean };

/** Describes what hook.js tells of a response it read; relay.js checks each field (CAPTURE_FIELDS). */
export type CapturedResponse = Pick<
	Capture,
	'method' | 'url' | 'status' | 'text' | 'at' | 'type'
>;

/** Describes what hook.js tells of a response it didn't read; relay.js checks each field (MISSED_FIELDS). */
export type MissedResponse = Omit<Missed, 'count'>;

/** Names the port a side panel opens to a tab's relay.js to watch it. */
export const WATCH_PORT = 'arbitrary-ui-watch';

/**
 * Describes what relay.js sends down that port: the page and what it missed first, then each capture
 * stored so far and each new one, one per message (Chrome refuses a message over 64 MiB).
 */
export type RelayMessage =
	| {
			type: 'hello';
			page: string;
			missed: Missed[];
			/** Tells whether the page scripts started after the page did: what it loaded before isn't listed. */
			late: boolean;
			/** Tells whether the page waits for a click on a block (pick.js). */
			picking: boolean;
	  }
	| { type: 'capture'; capture: Capture }
	/** The page started or stopped waiting for a click on a block. */
	| { type: 'picking'; on: boolean }
	| { type: 'missed'; missed: Missed }
	/** Once the page has loaded, to each panel: the page's own text, when it isn't an HTML page. */
	| { type: 'document'; document: PageDocument }
	/** Likewise: an HTML page's JSON scripts, when it has any. */
	| { type: 'scripts'; scripts: PageScripts };

/**
 * Describes what relay.js asks the extension's worker (background.js): whether a side panel watches its
 * tab, and to forget that it did. capture.spec.ts runs background.js on them.
 */
export type BackgroundMessage = { type: 'watched?' } | { type: 'unwatch' };

/**
 * Describes what background.js tells an open side panel: the person clicked the toolbar button on this tab,
 * which lends the extension the tab until it leaves the site.
 */
export type PanelMessage = { type: 'lent'; tab?: number };

/** Lists every web site, as the manifest's `optional_host_permissions` lists them. */
export const EVERY_SITE = ['https://*/*', 'http://*/*'];

/** Builds the pattern that grants a page's whole site (`https://shop.test/*`); none for a page off the web. */
export function sitePattern(page?: string): string | undefined {
	try {
		const u = new URL(page ?? '');
		return /^https?:$/.test(u.protocol) ? `${u.origin}/*` : undefined;
	} catch {
		return undefined;
	}
}

/** Gives a page's site with core's siteOf, `''` when it has none: for the messages that name it. */
export const siteName = (page?: string) => siteOf(page) ?? '';

/** Gives the `chrome.storage.session` key saying a side panel watches tab `id`. background.js builds it too. */
export const watchKey = (id: number) => `watch:${id}`;

export interface Summary {
	value: unknown;
	/** Counts the items in the response's list: the array itself, or its biggest array field. */
	rows: number;
	/** Marks fields given by position, with no names (see isPositional): never opened unasked. */
	positional?: boolean;
	/** Says how the JSON was wrapped (a guard, chunk lengths), when it wasn't bare. */
	framing?: string;
	/** Marks it as read as a log (NDJSON lines). */
	log?: boolean;
	/** Marks a picked block that isn't data, shown as the text it is. */
	text?: boolean;
	/** Holds the options the text states itself (parseResponse's `comments`): a CSV's headings as written, text shown as text. */
	auiOptions?: AuiOptions;
	error?: string;
}

/**
 * Shows a picked block that isn't data: the person picked it, so it was text on the page. From a
 * code block or text box as code, its spacing kept; else with its lines as written.
 */
const pickedText = (c: Capture): Summary => ({
	value: c.text,
	rows: 0,
	text: true,
	...(c.code && { auiOptions: { $: { format: 'code' } } })
});

export function summarize(c: Capture, options: ReadOptions = {}): Summary {
	try {
		const { value, framing, log, comments } = parseResponse(
			c.text,
			readName(c),
			options
		);
		if (c.picked && typeof value === 'string') return pickedText(c);
		if (Array.isArray(value) && isPositional(value))
			return {
				value,
				rows: 0,
				positional: true,
				framing
			};
		return {
			value,
			rows: rowCount(value),
			framing,
			log: !!log,
			auiOptions: comments
		};
	} catch (e) {
		if (c.picked) return pickedText(c);
		return {
			value: undefined,
			rows: 0,
			error: messageOf(e)
		};
	}
}

/** Counts the rows in a value: `{ data: [...], total }` counts as a list as much as a bare array does. */
export function rowCount(value: unknown): number {
	if (Array.isArray(value)) return value.length;
	if (value === null || typeof value !== 'object') return 0;
	let most = 0;
	for (const v of Object.values(value))
		if (Array.isArray(v)) most = Math.max(most, v.length);
	return most;
}

/**
 * Chooses what the picker should open: the block the person picked last on the page, else the newest
 * list, else the newest response with field names. The page's whole state (`__NEXT_DATA__`) only when
 * no response or query is worth it, its JSON-LD only when nothing else is there: they describe the
 * page, the responses fill it.
 */
export function pick(
	captures: Capture[],
	summaries: Map<number, Summary>
): Capture | undefined {
	const lastPicked = lastPick(captures);
	if (lastPicked) return lastPicked;
	const newest = [...captures].reverse();
	const best = (list: Capture[]) =>
		list.find((c) => (summaries.get(c.id)?.rows ?? 0) >= 2)
		?? list.find((c) => !summaries.get(c.id)?.positional);
	const last = [NEXT_DATA_ID, STRUCTURED_ID];
	return (
		best(newest.filter((c) => !last.includes(c.id)))
		?? captures.find((c) => c.id === NEXT_DATA_ID)
		?? captures.find((c) => c.id === STRUCTURED_ID)
	);
}

/** Finds the block picked on the page most recently: a block picked again counts from its new time. */
export function lastPick(captures: Capture[]): Capture | undefined {
	let last: Capture | undefined;
	for (const c of captures)
		if (c.picked && (!last || c.at >= last.at)) last = c;
	return last;
}

/**
 * Splits a URL for a one-line label: the last path segment is the part that tells requests
 * apart (`orders`, `sparkles_dark_v4.json`), the rest is context. Another origin keeps its host.
 */
export function urlParts(
	url: string,
	page?: string
): { lead: string; name: string; query: string } {
	try {
		const u = new URL(url);
		const local = page && new URL(page).origin === u.origin;
		const path = u.pathname.replace(/\/$/, '');
		const cut = path.lastIndexOf('/') + 1;
		return {
			lead: `${local ? '' : u.host}${path.slice(0, cut)}`,
			name: path.slice(cut),
			query: u.search
		};
	} catch {
		return {
			lead: '',
			name: url,
			query: ''
		};
	}
}

/** Formats a response's size as cells show sizes: "12.3 KB". */
export const size = (text: string) => formatBytes(text.length);
