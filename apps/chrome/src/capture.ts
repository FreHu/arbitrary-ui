import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { isPositional } from '@arbitrary-ui/core/infer/shape';
import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import {
	DocumentReader,
	valueShown,
	type DocumentRead
} from '@arbitrary-ui/viewer/document/read';
import { cellReading, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import { repairCutJson } from '@arbitrary-ui/core/infer/formats/cut-json';
import {
	pageEntries,
	SCRIPT_SELECTOR,
	type PageEntry,
	type PageHead,
	type PageScript
} from '@arbitrary-ui/core/infer/formats/page-data';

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
	/** Holds why a page's JSON-LD block isn't JSON (core's PageEntry `error`): shown in place of its data. */
	invalidJson?: string;
	/** Holds options for showing it, such as a field's description on hover (core's PageEntry `options`). */
	options?: AuiOptions;
	/** Lists plain facts about its fields, each marked beside the field (core's PageEntry `notes`). */
	notes?: PageEntry['notes'];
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

/** Sets how many captures a panel keeps (relay.js keeps as many). */
export const KEEP = 40;

/**
 * Sets the size above which a response body, or a page shown as text, isn't captured (hook.js and relay.js
 * have the same).
 */
export const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Caps the bodies a list holds together: the oldest go first. A page polling a large,
 * changing response would otherwise keep KEEP of them. relay.js has the same.
 */
export const MAX_STORED = 32 * 1024 * 1024;

/**
 * Matches the content types whose responses are captured: JSON (`application/json`, `application/problem+json`),
 * TOML, CSV (`text/csv`, `text/tab-separated-values`) and XML data (`application/xml`, `text/xml`, `application/rss+xml`), not a page's XHTML or an SVG
 * drawing (hook.js has the same).
 */
export const CAPTURED_TYPE =
	/\bjson\b|\+json|\btoml\b|\bcsv\b|\btab-separated-values\b|^(?:application|text)\/(?:xml|(?!xhtml\+|svg\+)[\w.-]+\+xml)\s*(?:;|$)/i;
export const isCaptured = (type?: string | null) =>
	CAPTURED_TYPE.test(type ?? '');

/**
 * Adds one more response to the list, newest last. A response the page loaded before, same
 * method, URL and body, moves to the end with its count raised instead of being listed twice:
 * pages poll. relay.js does the same in the page, in plain JavaScript.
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
	 * Gives why it wasn't captured while a panel watched: over MAX_BYTES, or a body the page asked an
	 * XHR to parse as HTML, which gives none for JSON. Unset: it loaded before a panel watched.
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
	/** Holds the type the browser reports (`document.contentType`): `text/plain`, `application/json`. */
	contentType: string;
	text: string;
	at: number;
}

/**
 * Matches the content types the browser shows as text and that may hold data: any `text/` but a page's own
 * (HTML, styles, scripts), and JSON, YAML, TOML and NDJSON under `application/` (relay.js has the same).
 */
export const TEXT_DOCUMENT =
	/^text\/(?!html|css|javascript|ecmascript|xml)|\bjson\b|\+json|yaml|\btoml\b|ndjson/i;

/** Matches the content types that say data by themselves, whatever the address ends in. */
const DATA_TYPE =
	/\bjson\b|\+json|yaml|\btoml\b|ndjson|^text\/(csv|tab-separated-values)/i;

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
 * Gives the extension of the format a content type says, where the text alone may not tell: YAML,
 * TOML, a CSV of one column. An export that failed often answers JSON under its CSV type, so a text that
 * starts as JSON is left to be read by what it holds.
 */
function namedExtension({ type = '', text }: Capture): string | undefined {
	if (/yaml/i.test(type)) return 'yaml';
	if (/\btoml\b/i.test(type)) return 'toml';
	if (/^\s*[[{]/.test(text)) return undefined;
	if (/\bcsv\b/i.test(type)) return 'csv';
	if (/\btab-separated-values\b/i.test(type)) return 'tsv';
	return undefined;
}

/**
 * Names the text the viewer reads: the capture's own name, or with `.yaml`, `.toml` or `.csv` after it
 * when its content type says that format (`application/yaml`, `text/csv`) and the name doesn't. A block picked on a
 * page that shows one data file (a repository's `…/blob/main/clippy.toml`) takes that file's name, so
 * it reads as the file would; not a markdown file's, whose rendered page holds blocks of other kinds.
 */
export function readName(c: Capture): string | undefined {
	if (c.picked && !c.name) {
		const page = fileName(c.url);
		return isDataFile(page) && readerKindOf(page) !== 'markdown'
			? page
			: undefined;
	}
	const extension = namedExtension(c);
	if (!extension) return c.name;
	const name = c.name ?? fileName(c.url);
	return readerKindOf(name) === readerKindOf(`x.${extension}`)
		? name
		: `${name || 'response'}.${extension}`;
}

/**
 * Holds an HTML page's JSON `<script>` blocks, each as written with its attributes. relay.js reads them
 * from the tab, as it reads a file shown as text: a server-rendered page carries its data there.
 */
export interface PageScripts {
	url: string;
	scripts: PageScript[];
	/** Holds what its markup says about it without showing it: title, meta tags, links (core's PageHead). */
	head?: PageHead;
	at: number;
}

export type { PageHead, PageScript };

/** Holds the selector relay.js reads the blocks by. */
export { SCRIPT_SELECTOR };

export const STRUCTURED_ID = -2;
export const NEXT_DATA_ID = -3;
export const PAGE_HEAD_ID = -4;
export const NUXT_DATA_ID = -5;
/** Starts the ids, counting down, for a page's other entries, in the order it wrote them. */
const PAGE_IDS = -10;

/** Tells whether an entry is one the page wrote into itself, not a response relay.js captured. */
const fromPage = (c: Capture) => c.id < 0;

/**
 * Makes the entries a page's JSON scripts give, as core's pageEntries reads them, numbered for the
 * panel's list: the JSON-LD and Next.js' and Nuxt's state at fixed ids, the rest counting down in page order.
 */
export function pageCaptures(p: PageScripts): Capture[] {
	const FIXED: Partial<Record<PageEntry['kind'], number>> = {
		page: PAGE_HEAD_ID,
		'json-ld': STRUCTURED_ID,
		next: NEXT_DATA_ID,
		nuxt: NUXT_DATA_ID
	};
	let next = PAGE_IDS;
	return pageEntries(p.url, p.scripts, p.head).map(
		({ kind, error, options, ...e }) => ({
			...e,
			...(error !== undefined && { invalidJson: error }),
			...(options && { options }),
			id: FIXED[kind] ?? next--,
			at: p.at,
			count: 1
		})
	);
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
 * tab, and to forget that it did.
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

/** Holds what the list and the page need of a capture, read once. */
export interface Summary {
	/** Holds the capture as read: the same one while the page loads the response again, which only counts higher. */
	capture: Capture;
	/** Holds the capture's reader, for the viewer to read by too: what was read here isn't read again there. */
	reader: CaptureReader;
	/** Counts the items in the response's list: the array itself, or its biggest array field. */
	rows: number;
	/** Marks fields given by position, with no names (see isPositional): never opened unasked. */
	positional?: boolean;
	/** Marks a body shown as the text it is: a picked block that isn't data, or one that doesn't read. */
	text?: boolean;
	/** Marks a long markdown text still being timed (markdownCheck): read once the verdict is in. */
	checking?: boolean;
	/** Says what the reader should know about how it shows: a body that doesn't read, shown as text. */
	note?: string;
	/** Says why the entry is no data at all, over its text: a JSON-LD block that isn't JSON. */
	error?: string;
}

/**
 * Reads a capture as every host reads a text, but for what doesn't read: JSON cut off partway shows as far as it
 * goes, a JSON-LD block that isn't JSON as its code, a block picked on the page and any other body as its text.
 */
export class CaptureReader extends DocumentReader {
	readonly #capture: Capture;
	/** Says which of those the body is, and why. */
	note: string | undefined;
	asText = false;

	constructor(capture: Capture) {
		super();
		this.#capture = capture;
	}

	protected override readAnew(
		...input: Parameters<DocumentReader['readAnew']>
	): DocumentRead {
		const { invalidJson, picked } = this.#capture;
		this.note = undefined;
		this.asText = false;
		// The app's reader would forgive what search engines don't: the strict parser's verdict stands. The language
		// is named, as one guessed (HTML, of a block in an HTML comment) would lay the text out its own way.
		if (invalidJson !== undefined) {
			this.asText = true;
			return {
				...valueShown(this.#capture.text),
				comments: { $: { format: 'code', language: 'json' } }
			};
		}
		try {
			const read = super.readAnew(...input);
			return picked && typeof read.value === 'string'
				? this.#pickedText()
				: read;
		} catch (e) {
			return picked ? this.#pickedText() : this.#notRead(messageOf(e));
		}
	}

	/**
	 * Shows a picked block that isn't data: the person picked it, so it was text on the page. From a
	 * code block or text box as code, its spacing kept; else with its lines as written.
	 */
	#pickedText(): DocumentRead {
		this.asText = true;
		return {
			...valueShown(this.#capture.text),
			...(this.#capture.code && { comments: { $: { format: 'code' } } })
		};
	}

	/**
	 * Shows a body that doesn't read as its format: JSON cut off partway closed where it stops
	 * (repairCutJson), anything else as its text, its spacing kept. The note says which, and why.
	 */
	#notRead(message: string): DocumentRead {
		const { text } = this.#capture;
		const cut = repairCutJson(text);
		if (cut) {
			this.note = t('extension.cutOff');
			return valueShown(cut.value);
		}
		this.asText = true;
		this.note = t('extension.shownAsText', { message });
		return { ...valueShown(text), comments: { $: { format: 'code' } } };
	}
}

/**
 * Reads the `header` parameter RFC 4180 gives a CSV's content type (`text/csv; header=absent`): `absent`
 * says the first line is data, `present` that it names the columns. Undefined when the type doesn't
 * say. A response captured from `fetch` or XHR, or in DevTools, carries its parameters; a CSV opened by
 * its address doesn't, as the browser reports only `text/csv` for it (`document.contentType`).
 */
export function headerParameter(type: string | undefined): boolean | undefined {
	const m =
		type
		&& /^\s*text\/(csv|tab-separated-values)\s*;.*\bheader\s*=\s*"?(present|absent)"?/i.exec(
			type
		);
	return m ? m[2].toLowerCase() === 'present' : undefined;
}

/**
 * Gives the options a capture states, as its aui file would: its own, and whether a CSV's first line is a header,
 * where its content type says so.
 */
export function captureOptions(c: Capture): AuiOptions {
	const header = headerParameter(c.type);
	return header === undefined
		? (c.options ?? {})
		: { ...c.options, $: { ...c.options?.$, header } };
}

/**
 * Reads a capture for the list, by the options the viewer reads it by too: `missing`, the reader's words for a
 * missing value, and what the capture states. While a long markdown text is being timed, nothing is read yet.
 */
export function summarize(
	c: Capture,
	missing?: readonly string[],
	reader = new CaptureReader(c)
): Summary {
	const read = reader.read({
		text: c.text,
		name: readName(c),
		options: { missing, ...cellReading(captureOptions(c)) }
	});
	const { value, checking } = read;
	const error =
		c.invalidJson === undefined
			? read.error
			: t('extension.invalidJsonLd', { message: c.invalidJson });
	const about = { capture: c, reader, note: reader.note, error };
	if (checking || error !== undefined) return { ...about, rows: 0, checking };
	if (reader.asText) return { ...about, rows: 0, text: true };
	if (Array.isArray(value) && isPositional(value))
		return { ...about, rows: 0, positional: true };
	return { ...about, rows: rowCount(value) };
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
 * list, else the newest response with field names. The page's whole state (`__NEXT_DATA__`, `__NUXT_DATA__`) only when
 * no response or query is worth it, its JSON-LD only when nothing else is there: they describe the
 * page, the responses fill it. A block that isn't JSON only when nothing reads.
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
		?? list.find((c) => {
			const s = summaries.get(c.id);
			return !s?.positional && s?.error === undefined;
		});
	const last = [NEXT_DATA_ID, NUXT_DATA_ID, STRUCTURED_ID, PAGE_HEAD_ID];
	return (
		best(newest.filter((c) => !last.includes(c.id)))
		?? captures.find((c) => c.id === NEXT_DATA_ID)
		?? captures.find((c) => c.id === NUXT_DATA_ID)
		?? captures.find((c) => c.id === STRUCTURED_ID)
		?? captures.find((c) => c.id === PAGE_HEAD_ID)
		?? captures.find((c) => summaries.get(c.id)?.error !== undefined)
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
