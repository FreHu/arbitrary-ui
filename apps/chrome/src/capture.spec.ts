// hook.js, relay.js and background.js run as plain scripts and can't import capture.ts: these run
// them on stand-in globals and check they do what the panels' TypeScript does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	DOCUMENT_ID,
	documentCapture,
	EVERY_SITE,
	headerParameter,
	isCaptured,
	CAPTURED_TYPE,
	KEEP,
	MAX_BYTES,
	MAX_STORED,
	pick,
	PICKED_IDS,
	sitePattern,
	NEXT_DATA_ID,
	pageCaptures,
	SCRIPT_SELECTOR,
	STRUCTURED_ID,
	type PageScript as JsonScript,
	summarize,
	readName,
	TEXT_DOCUMENT,
	WATCH_PORT,
	withCapture,
	withMissed,
	withRelayed,
	withRelayedMissed,
	watchKey,
	type BackgroundMessage,
	type Capture,
	type Missed,
	type RelayHandle,
	type RelayMessage
} from './capture';

const script = (name: string) =>
	readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');

type Listener = (e: { source: unknown; data: unknown }) => void;

/** Counts the response copies hook.js read and let go of, since a spec set them to 0. */
const bodies = { read: 0, cancelled: 0 };

/**
 * Runs hook.js over a stand-in fetch and returns what it posts for one response. It is told `watch`
 * before the response loads, or `later` after it.
 */
async function hooked(
	type: string,
	body: string | Uint8Array,
	watch?: boolean,
	later?: boolean
) {
	const posted: { arbitraryUi: string; text?: string; size?: number }[] = [];
	const listeners: Listener[] = [];
	const win = {
		fetch: async () => ({
			url: 'https://example.com/api',
			status: 200,
			headers: {
				get: (h: string) => (h === 'content-type' ? type : String(body.length))
			},
			clone: () => ({
				arrayBuffer: async () => {
					bodies.read++;
					return typeof body === 'string'
						? new TextEncoder().encode(body).buffer
						: body.buffer;
				},
				body: { cancel: async () => void bodies.cancelled++ }
			})
		}),
		addEventListener: (_: string, f: Listener) => listeners.push(f),
		postMessage: (m: (typeof posted)[number]) => posted.push(m)
	};
	class XMLHttpRequest {
		open() {}
	}
	new Function('window', 'location', 'XMLHttpRequest', script('hook.js'))(
		win,
		{ origin: 'https://example.com' },
		XMLHttpRequest
	);
	const tell = (on?: boolean) => {
		if (on === undefined) return;
		for (const f of listeners)
			f({ source: win, data: { arbitraryUi: 'watch', on } });
	};
	tell(watch);
	await win.fetch();
	await new Promise((r) => setTimeout(r));
	if (later !== undefined) {
		// Nothing is read, nor said, before the answer.
		expect(posted).toEqual([]);
		expect(bodies.read).toBe(0);
	}
	tell(later);
	await new Promise((r) => setTimeout(r));
	return posted;
}

/**
 * Runs hook.js over a stand-in XHR that loads `response` as `responseType`, and returns what it posts.
 * It is told `watch` before the response loads, or, with `late`, after.
 */
async function hookedXhr(
	type: string,
	responseType: XMLHttpRequestResponseType,
	response: unknown,
	{ watch = true, late = false } = {}
) {
	const posted: { arbitraryUi: string; text?: string; size?: number }[] = [];
	const listeners: Listener[] = [];
	const win = {
		fetch: async () => undefined,
		addEventListener: (_: string, f: Listener) => listeners.push(f),
		postMessage: (m: (typeof posted)[number]) => posted.push(m)
	};
	class XMLHttpRequest {
		load?: () => void;
		status = 200;
		responseURL = 'https://example.com/api';
		responseType = responseType;
		response = response;
		responseText = String(response);
		open() {}
		addEventListener(_: string, f: () => void) {
			this.load = f;
		}
		getResponseHeader = () => type;
	}
	new Function('window', 'location', 'XMLHttpRequest', script('hook.js'))(
		win,
		{ origin: 'https://example.com' },
		XMLHttpRequest
	);
	const tell = () => {
		for (const f of listeners)
			f({ source: win, data: { arbitraryUi: 'watch', on: watch } });
	};
	if (!late) tell();
	const xhr = new XMLHttpRequest();
	xhr.open();
	xhr.load?.();
	if (late) tell();
	await new Promise((r) => setTimeout(r));
	return posted;
}

const captured = async (type: string, body: string) =>
	(await hooked(type, body, true)).some((m) => m.arbitraryUi === 'capture');

/** Describes what the tab shows, for relay.js to read: a file as text (`contentType`, `text`) or a page. */
interface Shown {
	href: string;
	contentType: string;
	text: string;
	/** Marks the tab as still loading when relay.js starts and the first panel connects. */
	loading?: boolean;
	/** Lists each `<script>` SCRIPT_SELECTOR finds. */
	scripts?: JsonScript[];
}

/**
 * Runs relay.js on a stand-in window, in a page at `href`, and gives a way to connect a panel to it: each
 * connection returns the list its messages arrive in.
 */
function runRelay(win: object, href: string) {
	let onConnect: (port: unknown) => void = () => {};
	new Function('window', 'chrome', 'location', script('relay.js'))(
		win,
		{
			runtime: {
				sendMessage: () => Promise.resolve(false),
				onConnect: { addListener: (f: typeof onConnect) => (onConnect = f) }
			}
		},
		{ href, origin: new URL(href).origin }
	);
	return () => {
		const got: RelayMessage[] = [];
		onConnect({
			name: WATCH_PORT,
			postMessage: (m: RelayMessage) => got.push(m),
			onDisconnect: { addListener: () => {} }
		});
		return got;
	};
}

/**
 * Runs relay.js on these messages from hook.js and returns what a panel connecting then sees. `shown`: the
 * tab's own document, loaded (if it was loading) before the second panel connects.
 */
function relayed(messages: unknown[], shown?: Shown) {
	let onMessage: Listener = () => {};
	let onLoad: () => void = () => {};
	const doc = shown && {
		readyState: shown.loading ? 'loading' : 'complete',
		contentType: shown.contentType,
		querySelector: () => ({ textContent: shown.text }),
		querySelectorAll: (selector: string) =>
			selector === SCRIPT_SELECTOR
				? (shown.scripts ?? []).map((s) => ({
						textContent: s.text,
						attributes: Object.entries(s.attributes).map(([name, value]) => ({
							name,
							value
						}))
					}))
				: [],
		body: { innerText: shown.text }
	};
	const win = {
		addEventListener: (name: string, f: Listener) => {
			if (name === 'message') onMessage = f;
			else if (name === 'load') onLoad = f as unknown as () => void;
		},
		postMessage: () => {},
		document: doc
	};
	const connect = runRelay(win, shown?.href ?? 'https://example.com/');
	// A panel watching all along: what it holds from the stream.
	const live = connect();
	for (const data of messages) onMessage({ source: win, data });
	if (doc?.readyState === 'loading') {
		doc.readyState = 'complete';
		onLoad();
	}
	// A panel opening now: what relay.js holds.
	const got = connect();
	const hello = got[0] as Extract<RelayMessage, { type: 'hello' }>;
	const captures = (ms: RelayMessage[]) =>
		ms.flatMap((m) => (m.type === 'capture' ? [m.capture] : []));
	const documents = (ms: RelayMessage[]) =>
		ms.flatMap((m) => (m.type === 'document' ? [m.document] : []));
	const scripts = (ms: RelayMessage[]) =>
		ms.flatMap((m) => (m.type === 'scripts' ? [m.scripts] : []));
	return {
		/** The page's JSON scripts, as the panel watching all along and the one opening now got them. */
		scripts: { live: scripts(live), now: scripts(got) },
		missed: hello.missed,
		captures: captures(got),
		/** The page's own document, as the panel watching all along and the one opening now got it. */
		documents: { live: documents(live), now: documents(got) },
		panel: captures(live).reduce<Capture[]>(withRelayed, []),
		panelMissed: live
			.flatMap((m) => (m.type === 'missed' ? [m.missed] : []))
			.reduce<Missed[]>(withRelayedMissed, [])
	};
}

/** Describes a page script as background.js registers it. */
interface PageScript {
	id: string;
	js: string[];
	matches: string[];
	runAt: string;
	world: string;
}

/**
 * Runs background.js on stand-ins and gives the sites granted (`granted`, changed by the test), the page scripts
 * it has registered, and its listeners to call.
 */
function worker(stored: Record<string, unknown> = {}, granted: string[] = []) {
	let onMessage: (
		m: unknown,
		sender: unknown,
		reply: (a: unknown) => void
	) => unknown = () => {};
	let onClicked: (tab: { id?: number; windowId?: number }) => void = () => {};
	let onGrants: () => void = () => {};
	let onInstalled: () => void = () => {};
	let onMenu: (
		info: { menuItemId: string },
		tab?: { id?: number; windowId?: number }
	) => void = () => {};
	const state = {
		granted,
		registered: [] as PageScript[],
		opened: [] as number[],
		sent: [] as unknown[],
		menu: [] as Record<string, unknown>[],
		/** Lists the scripts put into a tab, as `tab file world`, in order. */
		putIn: [] as string[]
	};
	const chrome = {
		contextMenus: {
			create: (item: Record<string, unknown>) => void state.menu.push(item),
			onClicked: { addListener: (f: typeof onMenu) => (onMenu = f) }
		},
		sidePanel: {
			setPanelBehavior: () => Promise.resolve(),
			open: async (o: { windowId: number }) =>
				void state.opened.push(o.windowId)
		},
		action: {
			onClicked: { addListener: (f: typeof onClicked) => (onClicked = f) }
		},
		permissions: {
			getAll: async () => ({ origins: state.granted }),
			onAdded: { addListener: (f: typeof onGrants) => (onGrants = f) },
			onRemoved: { addListener: () => {} }
		},
		scripting: {
			getRegisteredContentScripts: async () => state.registered,
			registerContentScripts: async (s: PageScript[]) =>
				void (state.registered = s),
			updateContentScripts: async (s: PageScript[]) =>
				void (state.registered = s),
			unregisterContentScripts: async () => void (state.registered = []),
			executeScript: async (o: {
				target: { tabId: number };
				files: string[];
				world?: string;
			}) =>
				void state.putIn.push(
					`${o.target.tabId} ${o.files.join()} ${o.world ?? 'ISOLATED'}`
				)
		},
		runtime: {
			onMessage: { addListener: (f: typeof onMessage) => (onMessage = f) },
			onInstalled: {
				addListener: (f: () => void) => {
					const before = onInstalled;
					onInstalled = () => {
						before();
						f();
					};
				}
			},
			onStartup: { addListener: () => {} },
			sendMessage: async (m: unknown) => void state.sent.push(m)
		},
		storage: {
			session: {
				get: async (k: string) => ({ [k]: stored[k] }),
				remove: async (k: string) => void delete stored[k]
			}
		},
		tabs: { onRemoved: { addListener: () => {} } }
	};
	new Function('chrome', 'importScripts', script('background.js'))(
		chrome,
		() => {}
	);
	return {
		state,
		click: (tab: { id?: number; windowId?: number }) => onClicked(tab),
		install: () => onInstalled(),
		/** Chooses menu item `id` on a page in `tab`, and returns once the scripts it puts in are in. */
		async choose(id: string, tab: { id?: number; windowId?: number }) {
			onMenu({ menuItemId: id }, tab);
			await new Promise((r) => setTimeout(r));
		},
		/** Fires the grants-changed event and returns what it has registered once it has caught up. */
		async grantsChanged() {
			onGrants();
			await new Promise((r) => setTimeout(r));
			return state.registered;
		},
		message: (msg: BackgroundMessage, tab: number) =>
			Promise.race([
				new Promise((r) => onMessage(msg, { tab: { id: tab } }, r)),
				new Promise((r) => setTimeout(() => r('no answer'), 50))
			])
	};
}

/** Gives its answer to `msg` from a page in tab `tab`, and the storage after. */
const background = (
	msg: BackgroundMessage,
	tab: number,
	stored: Record<string, unknown>
) => worker(stored).message(msg, tab);

describe('hook.js', () => {
	it('takes the content types isCaptured does: JSON, TOML, CSV, and XML that is data', async () => {
		const types = {
			'application/json': true,
			'application/json; charset=utf-8': true,
			'application/problem+json': true,
			'text/x-json': true,
			'application/xml': true,
			'text/xml; charset=utf-8': true,
			'application/rss+xml': true,
			'application/atom+xml': true,
			'application/soap+xml; charset=utf-8': true,
			'application/toml': true,
			'text/x-toml; charset=utf-8': true,
			'text/csv; charset=utf-8; header=present': true,
			'application/csv': true,
			'text/tab-separated-values': true,
			'application/xhtml+xml': false,
			'image/svg+xml': false,
			'application/xml-dtd': false,
			'text/html': false,
			'application/jsonp': false,
			'': false
		};
		for (const [type, expected] of Object.entries(types)) {
			expect(isCaptured(type), type).toBe(expected);
			expect(await captured(type, '{}'), type).toBe(expected);
		}
		expect(script('hook.js')).toContain(CAPTURED_TYPE.source);
	});

	// One byte more: the spec below.
	it('takes bodies up to MAX_BYTES', async () => {
		expect(await captured('application/json', 'x'.repeat(MAX_BYTES))).toBe(
			true
		);
	});

	it('lists a body over MAX_BYTES as missed, saying why, not as nothing', async () => {
		expect(
			await hooked('application/json', 'x'.repeat(MAX_BYTES + 1), true)
		).toEqual([
			expect.objectContaining({
				arbitraryUi: 'missed',
				size: MAX_BYTES + 1,
				why: 'tooLarge'
			})
		]);
	});

	it('reads no body while no panel watches: only what was loaded', async () => {
		expect(await hooked('application/json', '{"a":1}', false)).toEqual([
			expect.objectContaining({ arbitraryUi: 'missed', size: 7 })
		]);
		expect(
			(await hooked('application/json', '{"a":1}', false))[0]
		).not.toHaveProperty('text');
	});

	it('reads JSON an XHR took as bytes, a blob or an array buffer, as its text', async () => {
		const body = '{"a":"ř"}';
		for (const response of [
			new Blob([body]),
			new TextEncoder().encode(body).buffer
		])
			expect(
				await hookedXhr(
					'application/json',
					response instanceof Blob ? 'blob' : 'arraybuffer',
					response
				)
			).toEqual([
				expect.objectContaining({ arbitraryUi: 'capture', text: body })
			]);
	});

	it('lists bytes over MAX_BYTES as missed, without decoding them', async () => {
		expect(
			await hookedXhr(
				'application/json',
				'arraybuffer',
				new ArrayBuffer(MAX_BYTES + 1)
			)
		).toEqual([
			expect.objectContaining({
				arbitraryUi: 'missed',
				size: MAX_BYTES + 1,
				why: 'tooLarge'
			})
		]);
	});

	it('reads a response that came before relay.js said whether a panel watches only once one does', async () => {
		bodies.read = bodies.cancelled = 0;
		expect(await hooked('application/json', '{}', undefined, false)).toEqual([
			expect.objectContaining({ arbitraryUi: 'missed', size: 2 })
		]);
		expect(bodies).toEqual({ read: 0, cancelled: 1 });
		expect(await hooked('application/json', '{}', undefined, true)).toEqual([
			expect.objectContaining({ arbitraryUi: 'capture', text: '{}' })
		]);
		expect(bodies).toEqual({ read: 1, cancelled: 1 });
	});

	it('does the same for an XHR; what the page may have changed meanwhile is listed as missed', async () => {
		const load = async (
			as: XMLHttpRequestResponseType,
			response: unknown,
			watch: boolean
		) =>
			(
				await hookedXhr('application/json', as, response, { watch, late: true })
			).map((m) => [m.arbitraryUi, m.text]);
		expect(await load('text', '{}', true)).toEqual([['capture', '{}']]);
		expect(await load('text', '{}', false)).toEqual([['missed', undefined]]);
		expect(await load('json', {}, true)).toEqual([['missed', undefined]]);
	});

	it('decodes a body in the charset its type names', async () => {
		// "Žilina" as windows-1250 writes it.
		const body = new Uint8Array([0x8e, 0x69, 0x6c, 0x69, 0x6e, 0x61]);
		const type = 'text/csv; charset=windows-1250';
		expect(await hooked(type, body, true)).toEqual([
			expect.objectContaining({ text: 'Žilina' })
		]);
		expect(await hookedXhr(type, 'arraybuffer', body.buffer)).toEqual([
			expect.objectContaining({ text: 'Žilina' })
		]);
	});
});

describe('relay.js', () => {
	it('keeps and counts repeats as withCapture does', () => {
		// Ten endpoints polled, one of them answering differently each time, between one-offs.
		const responses = Array.from({ length: 3 * KEEP }, (_, i) => ({
			method: i % 10 === 7 ? 'POST' : 'GET',
			url: `https://example.com/${i % 3 ? `poll/${i % 10}` : `once/${i}`}`,
			status: 200 + (i % 4),
			text: i % 10 === 3 ? `{"at":${i}}` : `{"n":${i % 10}}`,
			at: i
		}));
		let next = 0;
		const expected = responses.reduce<Capture[]>(
			(list, r) => withCapture(list, r, () => next++),
			[]
		);
		expect(expected.some((c) => c.count > 1)).toBe(true);
		expect(expected).toHaveLength(KEEP);
		expect(
			relayed(responses.map((r) => ({ arbitraryUi: 'capture', ...r }))).captures
		).toEqual(expected);
	});

	it('holds MAX_STORED of bodies at most, as withCapture does', () => {
		// A large response polled with a cache-busting query: a new entry each time.
		const body = `"${'x'.repeat(5 * 1024 * 1024)}"`;
		const responses = Array.from({ length: 12 }, (_, i) => ({
			method: 'GET',
			url: `https://example.com/data?i=${i}`,
			status: 200,
			text: body,
			at: i
		}));
		let next = 0;
		const expected = responses.reduce<Capture[]>(
			(list, r) => withCapture(list, r, () => next++),
			[]
		);
		const stored = expected.reduce((n, c) => n + c.text.length, 0);
		expect(stored).toBeLessThanOrEqual(MAX_STORED);
		expect(expected.at(-1)?.url).toBe('https://example.com/data?i=11');
		expect(
			relayed(responses.map((r) => ({ arbitraryUi: 'capture', ...r }))).captures
		).toEqual(expected);
	});

	it('streams to an open panel the list it would send a panel opening now', () => {
		// Repeats, one-offs and large changing bodies: entries drop by count and by size.
		const big = 'x'.repeat(4 * 1024 * 1024);
		const responses = Array.from({ length: 3 * KEEP }, (_, i) => ({
			arbitraryUi: 'capture',
			method: 'GET',
			url: `https://example.com/${i % 3 ? `poll/${i % 5}` : `once/${i}`}`,
			status: 200,
			text: i % 7 ? `{"n":${i % 5}}` : `"${big}${i}"`,
			at: i
		}));
		const { captures, panel } = relayed(responses);
		expect(captures.length).toBeGreaterThan(0);
		expect(panel).toEqual(captures);
	});

	it('lists what it missed as withMissed does, and an open panel holds the same list', () => {
		// More different responses than KEEP, polls among them.
		const responses = Array.from({ length: 3 * KEEP }, (_, i) => ({
			method: 'GET',
			url: `https://example.com/${i % 3 ? `poll/${i % 5}` : `once/${i}`}`,
			status: 200,
			size: i,
			at: i
		}));
		const expected = responses.reduce<Missed[]>(withMissed, []);
		expect(expected.some((m) => m.count > 1)).toBe(true);
		expect(expected).toHaveLength(KEEP);
		const { missed, panelMissed } = relayed(
			responses.map((r) => ({ arbitraryUi: 'missed', ...r }))
		);
		expect(missed).toEqual(expected);
		expect(panelMissed).toEqual(expected);
	});

	it('takes only well-formed messages: a forged one breaks nothing after it', () => {
		const ok = {
			arbitraryUi: 'capture',
			method: 'GET',
			url: 'https://example.com/a',
			status: 200,
			text: '{}',
			at: 1
		};
		const { captures, missed } = relayed([
			{
				arbitraryUi: 'capture',
				method: 'GET',
				url: 'x',
				status: 200,
				at: 0
			},
			{ ...ok, status: '200' },
			{
				arbitraryUi: 'missed',
				method: 'GET',
				url: 'x',
				status: 200,
				at: 0,
				size: '1'
			},
			null,
			'capture',
			ok
		]);
		expect(captures.map((c) => c.url)).toEqual([ok.url]);
		expect(missed).toEqual([]);
	});
});

describe('the page itself, when the tab shows a file', () => {
	const file = (href: string, contentType: string, loading?: boolean) =>
		relayed([], {
			href,
			contentType,
			text: '{"name":"orders"}',
			loading
		}).documents;

	it('is read from the tab for each panel, with the type the browser reports', () => {
		const { live, now } = file(
			'https://raw.example.com/repo/package.json',
			'text/plain'
		);
		for (const got of [live, now])
			expect(got).toMatchObject([
				{
					url: 'https://raw.example.com/repo/package.json',
					contentType: 'text/plain',
					text: '{"name":"orders"}'
				}
			]);
	});

	it('waits for a page still loading: its text is whole only then', () => {
		const { live, now } = file(
			'https://example.com/orders.json',
			'application/json',
			true
		);
		expect(live).toHaveLength(1);
		expect(now).toHaveLength(1);
	});

	it('is never read from an HTML page, its styles or its scripts', () => {
		for (const type of [
			'text/html',
			'application/xhtml+xml',
			'text/css',
			'text/javascript',
			'image/svg+xml'
		])
			expect(file('https://example.com/orders.json', type).now).toEqual([]);
		expect(script('relay.js')).toContain(TEXT_DOCUMENT.source);
	});

	it('is read up to MAX_BYTES, as a response is', () => {
		const sized = (length: number) =>
			relayed([], {
				href: 'https://example.com/orders.json',
				contentType: 'application/json',
				text: 'x'.repeat(length)
			}).documents.now;
		expect(sized(MAX_BYTES)).toHaveLength(1);
		expect(sized(MAX_BYTES + 1)).toEqual([]);
		const over = relayed([], {
			href: 'https://example.com/orders.json',
			contentType: 'application/json',
			text: 'x'.repeat(MAX_BYTES + 1)
		});
		expect(over.missed).toEqual([
			expect.objectContaining({
				url: 'https://example.com/orders.json',
				why: 'tooLarge',
				count: 1
			})
		]);
	});

	it('is listed when it is data: by its content type, or by its name', () => {
		const listed = (url: string, contentType: string) =>
			documentCapture({
				url,
				contentType,
				text: 'a: 1',
				at: 0
			})?.name;
		// Says data by itself, whatever the address.
		expect(
			listed('https://example.com/api/orders?page=2', 'application/json')
		).toBe('orders');
		expect(listed('https://example.com/export', 'text/csv')).toBe('export');
		expect(listed('https://example.com/feed', 'application/problem+json')).toBe(
			'feed'
		);
		expect(listed('https://example.com/settings', 'application/toml')).toBe(
			'settings'
		);
		// Plain text, as a file host serves everything: the name tells.
		for (const name of [
			'package.json',
			'config.yaml',
			'orders.csv',
			'app.log',
			'rows.ndjson'
		])
			expect(listed(`https://raw.example.com/repo/${name}`, 'text/plain')).toBe(
				name
			);
		expect(
			listed('https://raw.example.com/repo/my%20orders.json', 'text/plain')
		).toBe('my orders.json');
		// The YAML reader takes almost any text: reading proves nothing.
		expect(
			listed('https://example.com/notes.txt', 'text/plain')
		).toBeUndefined();
		expect(listed('https://example.com/robots', 'text/plain')).toBeUndefined();
	});

	it("takes the list's place a response would, and is read by its name", () => {
		const own = documentCapture({
			url: 'https://example.com/README.md',
			contentType: 'text/plain',
			text: '# Orders\n\nText.',
			at: 5
		})!;
		expect(own.id).toBe(DOCUMENT_ID);
		const list = withRelayed([], own);
		// Sent again when a panel reconnects: one entry, not two.
		expect(withRelayed(list, own)).toHaveLength(1);
		expect(summarize(own).error).toBeUndefined();
	});
});

describe('a CSV response’s header parameter', () => {
	const capture = (type: string, text: string) => ({
		id: 1,
		method: 'GET',
		url: 'https://example.com/export',
		status: 200,
		text,
		at: 1,
		count: 1,
		name: 'export.csv',
		type
	});
	const firstRow = (type: string, text: string) =>
		(summarize(capture(type, text)).reader.shown.value as unknown[])[0];

	it('reads the type’s header=absent and header=present over the guess', () => {
		// A header of words over numbers: a header by the guess, data by the type.
		expect(
			firstRow('text/csv; charset=utf-8; header=absent', 'id,amount\n1,2\n')
		).toEqual({
			'column 1': 'id',
			'column 2': 'amount'
		});
		// Numbers over numbers: data by the guess, a header by the type.
		expect(firstRow('text/csv; header="present"', '1,2\n3,4\n')).toEqual({
			'1': 3,
			'2': 4
		});
	});

	it('reads only a CSV’s or TSV’s parameter', () => {
		expect(headerParameter('text/csv;header=absent')).toBe(false);
		expect(headerParameter('text/tab-separated-values; header=present')).toBe(
			true
		);
		expect(headerParameter('text/csv')).toBeUndefined();
		expect(headerParameter('application/json; header=absent')).toBeUndefined();
	});
});

const PAGE_URL = 'https://shop.example.com/about';
const ldJson = (text: string): JsonScript => ({
	attributes: { type: 'application/ld+json' },
	text
});
const json = (
	attributes: Record<string, string>,
	text: string
): JsonScript => ({
	attributes: { type: 'application/json', ...attributes },
	text
});
const fromScripts = (scripts: JsonScript[]) =>
	pageCaptures({
		url: PAGE_URL,
		scripts,
		at: 0
	});

describe("an HTML page's JSON scripts", () => {
	const page = (scripts: JsonScript[], contentType = 'text/html') =>
		relayed([], {
			href: PAGE_URL,
			contentType,
			text: '',
			scripts
		}).scripts;

	it('are read from the tab for each panel, as written, with their attributes', () => {
		const next = json({ id: '__NEXT_DATA__' }, '{"props":{}}');
		const { live, now } = page([
			ldJson('{"@type":"WebPage"}'),
			json({}, '  '),
			next
		]);
		for (const got of [live, now])
			expect(got).toMatchObject([
				{
					url: PAGE_URL,
					scripts: [
						{
							attributes: { type: 'application/ld+json' },
							text: '{"@type":"WebPage"}'
						},
						next
					]
				}
			]);
		expect(script('relay.js')).toContain(SCRIPT_SELECTOR);
	});

	it('are not sent from a page without any, nor from a file shown as text', () => {
		expect(page([]).now).toEqual([]);
		expect(page([ldJson('{}')], 'application/json').now).toEqual([]);
	});

	it('that the page wrote for itself only (settings, translations) make no entry', () => {
		expect(fromScripts([json({ id: 'i18n' }, '{"hello":"Hello"}')])).toEqual(
			[]
		);
	});
});

describe("an HTML page's JSON-LD", () => {
	const ORG =
		'{"@context":"https://schema.org","@type":"Organization","name":"Acme"}';
	const PAGE = '{"@type":"WebPage","name":"About"}';
	const listed = (blocks: string[]) =>
		fromScripts(blocks.map(ldJson)).find((c) => c.id === STRUCTURED_ID);

	it("is one entry, a block as written; one that isn't JSON is listed apart and says why", () => {
		const all = fromScripts([` ${ORG}\n`, '{"@type": "Broken",}'].map(ldJson));
		expect(all.find((c) => c.id === STRUCTURED_ID)).toMatchObject({
			method: 'JSON-LD',
			text: ORG
		});
		const broken = all.find((c) => c.invalidJson !== undefined)!;
		expect(broken).toMatchObject({
			method: 'JSON-LD',
			text: '{"@type": "Broken",}'
		});
		// The panel's own reader would take the trailing comma; search engines don't, nor does it here.
		expect(summarize(broken).error).toContain(broken.invalidJson);
		expect(listed(['not json'])).toBeUndefined();
	});

	it('several blocks are one @graph, under the context they share', () => {
		const graph = JSON.stringify({
			'@context': 'https://schema.org',
			'@graph': [{ '@type': 'WebSite', '@id': '#site' }]
		});
		const other = JSON.stringify({
			'@context': 'https://www.w3.org/ns/activitystreams',
			type: 'Note'
		});
		const several = listed([ORG, graph, PAGE, other])!;
		expect(JSON.parse(several.text)).toEqual({
			'@context': 'https://schema.org',
			'@graph': [
				{ '@type': 'Organization', name: 'Acme' },
				{ '@type': 'WebSite', '@id': '#site' },
				{ '@type': 'WebPage', name: 'About' },
				{
					'@context': 'https://www.w3.org/ns/activitystreams',
					type: 'Note'
				}
			]
		});
		expect(summarize(several).error).toBeUndefined();
	});

	it('opens only when the page loaded no response worth opening', () => {
		const ld = listed([ORG, PAGE])!;
		const orders: Capture = {
			id: 0,
			method: 'GET',
			url: 'https://shop.example.com/api/orders',
			status: 200,
			text: '{"id":1,"total":5}',
			at: 0,
			count: 1
		};
		const list = [orders, ld];
		const summaries = new Map(list.map((c) => [c.id, summarize(c)]));
		expect(pick(list, summaries)).toBe(orders);
		expect(pick([ld], summaries)).toBe(ld);
	});

	it("one that isn't JSON opens only when nothing else reads", () => {
		const all = fromScripts(['{"@type": "Broken",}', ORG, PAGE].map(ldJson));
		const summaries = new Map(all.map((c) => [c.id, summarize(c)]));
		expect(pick(all, summaries)?.id).toBe(STRUCTURED_ID);
		const broken = all.filter((c) => c.invalidJson !== undefined);
		expect(broken).toHaveLength(1);
		expect(pick(broken, summaries)).toBe(broken[0]);
	});

	it('an empty block says so in the list', () => {
		const [empty] = fromScripts([ldJson(' ')]).filter(
			(c) => c.invalidJson !== undefined
		);
		expect(summarize(empty).error).toBeTruthy();
	});
});

// The shape huggingface.co/chat writes: one block per fetch its server made, the body as text.
describe("SvelteKit's copies of what its server fetched", () => {
	const fetched = (
		url: string,
		body: unknown,
		more: Record<string, string> = {}
	) =>
		json(
			{
				'data-sveltekit-fetched': '',
				'data-url': url,
				...more
			},
			JSON.stringify({
				status: 200,
				statusText: '',
				headers: {},
				body: JSON.stringify(body)
			})
		);

	it('are each listed as the response they were, at their address', () => {
		const got = fromScripts([
			fetched('/chat/api/v2/models', {
				json: [{ id: 'omni' }, { id: 'llama' }]
			}),
			fetched(
				'https://api.example.com/feature-flags',
				{ json: { isAdmin: false } },
				{
					'data-ttl': '60'
				}
			)
		]);
		expect(got).toMatchObject([
			{
				method: 'GET',
				url: 'https://shop.example.com/chat/api/v2/models',
				status: 200,
				text: '{"json":[{"id":"omni"},{"id":"llama"}]}'
			},
			{ url: 'https://api.example.com/feature-flags' }
		]);
		expect(new Set(got.map((c) => c.id)).size).toBe(2);
		expect(got.every((c) => c.id < 0)).toBe(true);
	});

	it('a body written as base64 is bytes, not data', () => {
		expect(fromScripts([fetched('/logo', 'AAEC', { 'data-b64': '' })])).toEqual(
			[]
		);
	});

	it('are kept beside the responses, however many the page loads', () => {
		const own = fromScripts([fetched('/a', 1), fetched('/b', 2)]);
		let list = own.reduce(withRelayed, []);
		for (let i = 0; i < KEEP + 5; i++)
			list = withRelayed(list, {
				id: i,
				method: 'GET',
				url: `https://shop.example.com/api/${i}`,
				status: 200,
				text: '{}',
				at: i,
				count: 1
			});
		expect(list.filter((c) => c.id < 0)).toHaveLength(2);
		expect(list.filter((c) => c.id >= 0)).toHaveLength(KEEP);
	});
});

// The shapes target.com and rohlik.cz write: Next.js' page state with a TanStack Query cache in
// its props or page props.
describe("Next.js' page state", () => {
	const query = (queryKey: unknown[], data: unknown) => ({
		dehydratedAt: 1,
		queryKey,
		queryHash: JSON.stringify(queryKey),
		state: {
			data,
			status: 'success',
			fetchStatus: 'idle'
		}
	});
	const nextData = (props: unknown) =>
		json(
			{ id: '__NEXT_DATA__' },
			JSON.stringify({
				props,
				page: '/',
				query: {},
				buildId: 'b1'
			})
		);

	it('is one entry as written, and each cached query one more, named by its key', () => {
		const got = fromScripts([
			nextData({
				pageProps: {
					dehydratedState: {
						mutations: [],
						queries: [
							query(['cart', {}], { items: [] }),
							query(['navigationCategories'], [{ id: 1 }, { id: 2 }]),
							query(['user'], undefined)
						]
					}
				}
			})
		]);
		expect(got.map((c) => [c.method, c.label])).toEqual([
			['Next.js', undefined],
			['Query', 'cart {}'],
			['Query', 'navigationCategories']
		]);
		expect(got[0].id).toBe(NEXT_DATA_ID);
		expect(JSON.parse(got[2].text)).toEqual([{ id: 1 }, { id: 2 }]);
	});

	it('finds the cache in props as well as page props', () => {
		const got = fromScripts([
			nextData({
				pageProps: { statusCode: 200 },
				dehydratedState: {
					queries: [
						query(['@web/domain-product/get-pdp', { tcin: '1' }], { price: 5 })
					]
				}
			})
		]);
		expect(got.map((c) => c.label)).toEqual([
			undefined,
			'@web/domain-product/get-pdp {"tcin":"1"}'
		]);
	});

	it("a key's long part shows as {…}, the whole key in the tooltip", () => {
		const variables = {
			category: '4yi5p',
			count: 24,
			offset: 0,
			visitor_id: '01A1DA12811102009B787B148F27A445'
		};
		const [, q] = fromScripts([
			nextData({
				dehydratedState: {
					queries: [
						query(
							[
								'platform/domain-cdui-orchestrations/fetch-cdui-layout-v1',
								variables
							],
							{ modules: [] }
						)
					]
				}
			})
		]);
		expect(q.label).toBe(
			'platform/domain-cdui-orchestrations/fetch-cdui-layout-v1 {…}'
		);
		expect(q.tooltip).toBe(
			`platform/domain-cdui-orchestrations/fetch-cdui-layout-v1 ${JSON.stringify(variables)}`
		);
	});

	it("isn't listed when it isn't JSON", () => {
		expect(fromScripts([json({ id: '__NEXT_DATA__' }, '{props')])).toEqual([]);
	});

	it('opens after responses and queries, before JSON-LD', () => {
		const [state, list] = fromScripts([
			nextData({
				pageProps: {
					dehydratedState: {
						queries: [query(['products'], [{ id: 1 }, { id: 2 }])]
					}
				}
			})
		]);
		const ld = fromScripts([ldJson('[{"@type":"A"},{"@type":"B"}]')])[0];
		const all = [list, state, ld];
		const summaries = new Map(all.map((c) => [c.id, summarize(c)]));
		expect(pick(all, summaries)).toBe(list);
		expect(pick([state, ld], summaries)).toBe(state);
	});
});

describe('summarize', () => {
	it('reads an XML response, which has no name to go by', () => {
		const xml: Capture = {
			id: 0,
			method: 'GET',
			url: 'https://example.com/api/orders',
			status: 200,
			text: '<orders><order id="1"/><order id="2"/></orders>',
			at: 0,
			count: 1
		};
		expect(summarize(xml).reader.shown.value).toEqual({
			orders: { order: [{ '@id': 1 }, { '@id': 2 }] }
		});
	});

	const response = (text: string): Capture => ({
		id: 0,
		method: 'GET',
		url: 'https://example.com/api/orders.json',
		status: 200,
		text,
		at: 0,
		count: 1
	});

	it('shows a body that doesn’t read as its text, with why as a note', () => {
		const text = '{"orders": [1, 2,, 3], "total": 6}';
		const s = summarize(response(text));
		expect(s).toMatchObject({ rows: 0, text: true });
		expect(s.reader.shown.value).toBe(text);
		expect(s.error).toBeUndefined();
		expect(s.reader.shown.hasValue).toBe(true);
		expect(s.note).toMatch(/doesn't read as data/);
	});

	it('closes a body cut off partway where it stops', () => {
		const s = summarize(
			response(
				'[{"sku": "A-1", "qty": 2}, {"sku": "B-2", "qty": 5}, {"sku": "C'
			)
		);
		expect(s.reader.shown.value).toEqual([
			{ sku: 'A-1', qty: 2 },
			{ sku: 'B-2', qty: 5 },
			{ sku: 'C' }
		]);
		expect(s.rows).toBe(3);
		expect(s.note).toMatch(/stops partway/);
	});
});

describe('background.js', () => {
	it('answers whether a panel watches the tab by the key watchKey builds', async () => {
		const stored: Record<string, unknown> = { [watchKey(7)]: true };
		expect(await background({ type: 'watched?' }, 7, stored)).toBe(true);
		expect(await background({ type: 'watched?' }, 8, stored)).toBe(false);
		await background({ type: 'unwatch' }, 7, stored);
		expect(stored).toEqual({});
	});

	it('registers the page scripts for the sites granted, and for no other', async () => {
		const w = worker();
		expect(await w.grantsChanged()).toEqual([]);

		w.state.granted = ['https://shop.test/*'];
		const scripts = await w.grantsChanged();
		expect(scripts.map((s) => [s.id, s.world, s.runAt])).toEqual([
			['hook', 'MAIN', 'document_start'],
			['relay', 'ISOLATED', 'document_start']
		]);
		expect(scripts.map((s) => s.matches)).toEqual([
			['https://shop.test/*'],
			['https://shop.test/*']
		]);

		w.state.granted = ['https://shop.test/*', 'https://api.test/*'];
		expect((await w.grantsChanged()).map((s) => s.matches)).toEqual([
			['https://shop.test/*', 'https://api.test/*'],
			['https://shop.test/*', 'https://api.test/*']
		]);

		w.state.granted = [];
		expect(await w.grantsChanged()).toEqual([]);
	});

	it('opens the panel on a click on its button, and tells an open one', () => {
		const w = worker();
		w.click({ id: 7, windowId: 2 });
		expect(w.state.opened).toEqual([2]);
		expect(w.state.sent).toEqual([{ type: 'lent', tab: 7 }]);
	});

	it("adds one item to web pages' right-click menu, and puts nothing in a page for it", () => {
		const w = worker();
		w.install();
		expect(w.state.menu).toEqual([
			{
				id: 'arbitrary-ui-pick',
				title: 'Show in Arbitrary UI…',
				contexts: ['page', 'selection', 'editable', 'link'],
				documentUrlPatterns: ['https://*/*', 'http://*/*']
			}
		]);
		expect(w.state.putIn).toEqual([]);
	});

	it('on that item, opens the panel, tells an open one, and puts in the picker after relay.js and hook.js', async () => {
		const w = worker();
		await w.choose('arbitrary-ui-pick', { id: 7, windowId: 2 });
		expect(w.state.opened).toEqual([2]);
		expect(w.state.sent).toEqual([{ type: 'lent', tab: 7 }]);
		expect(w.state.putIn).toEqual([
			'7 relay.js ISOLATED',
			'7 hook.js MAIN',
			'7 pick.js ISOLATED'
		]);
	});

	it('does nothing for another item, or a menu off any tab', async () => {
		const w = worker();
		await w.choose('something-else', { id: 7, windowId: 2 });
		await w.choose('arbitrary-ui-pick', {});
		expect(w.state.opened).toEqual([]);
		expect(w.state.putIn).toEqual([]);
	});
});

describe('relay.js, with blocks picked on the page', () => {
	/** Runs relay.js on a stand-in page and gives its handle for pick.js and what a panel connecting gets. */
	function relayPicks() {
		const win: { arbitraryUiRelay?: RelayHandle } & Record<string, unknown> = {
			addEventListener: () => {},
			postMessage: () => {},
			document: { readyState: 'loading' }
		};
		const connect = runRelay(win, 'https://shop.test/admin');
		return { handle: win.arbitraryUiRelay!, connect };
	}

	it('streams a picked block to a watching panel as a capture it opens, and keeps it for the next panel', () => {
		const { handle, connect } = relayPicks();
		const live = connect();
		handle.picking(true);
		handle.pick({
			text: 'a\tb\n1\t2',
			label: 'table#prices',
			name: 'table.tsv'
		});
		handle.picking(false);
		const picked = live.flatMap((m) =>
			m.type === 'capture' ? [m.capture] : []
		);
		expect(picked).toEqual([
			expect.objectContaining({
				id: PICKED_IDS,
				method: 'Picked',
				url: 'https://shop.test/admin',
				text: 'a\tb\n1\t2',
				label: 'table#prices',
				name: 'table.tsv',
				picked: true
			})
		]);
		expect(live.filter((m) => m.type === 'picking')).toEqual([
			{ type: 'picking', on: true },
			{ type: 'picking', on: false }
		]);
		expect(summarize(picked[0]).reader.shown.value).toEqual([{ a: 1, b: 2 }]);

		const later = connect();
		expect(later[0]).toMatchObject({ type: 'hello', picking: false });
		expect(later.filter((m) => m.type === 'capture')).toEqual([
			{ type: 'capture', capture: picked[0] }
		]);
	});

	it("keeps whether a block came from a code block, and adds nothing when it didn't", () => {
		const { handle, connect } = relayPicks();
		handle.pick({ text: 'run()', label: 'pre', code: true });
		handle.pick({ text: 'hello', label: 'p', code: false });
		const got = connect().flatMap((m) =>
			m.type === 'capture' ? [m.capture] : []
		);
		expect(got.map((c) => c.code)).toEqual([true, undefined]);
	});

	it('tells a panel opening mid-pick that the page waits for a click', () => {
		const { handle, connect } = relayPicks();
		handle.picking(true);
		expect(connect()[0]).toMatchObject({ type: 'hello', picking: true });
	});

	it('moves a block picked again up as the newest, under its first id', () => {
		const { handle, connect } = relayPicks();
		handle.pick({ text: 'one', label: 'pre' });
		handle.pick({ text: 'two', label: 'pre' });
		handle.pick({ text: 'one', label: 'pre' });
		const ids = connect().flatMap((m) =>
			m.type === 'capture' ? [[m.capture.id, m.capture.text]] : []
		);
		expect(ids).toEqual([
			[PICKED_IDS - 1, 'two'],
			[PICKED_IDS, 'one']
		]);
	});

	it('lists a block over MAX_BYTES as missed, too large, rather than sending it', () => {
		const { handle, connect } = relayPicks();
		handle.pick({ text: 'x'.repeat(MAX_BYTES + 1), label: 'pre' });
		const got = connect();
		expect(got.filter((m) => m.type === 'capture')).toEqual([]);
		expect((got[0] as Extract<RelayMessage, { type: 'hello' }>).missed).toEqual(
			[expect.objectContaining({ method: 'Picked', why: 'tooLarge' })]
		);
	});

	it('keeps picked blocks however many responses the page loads after them', () => {
		const response = (n: number): Capture => ({
			id: n,
			method: 'GET',
			url: `https://shop.test/api/${n}`,
			status: 200,
			text: `{"n":${n}}`,
			at: n,
			count: 1
		});
		const panel = [
			{ ...response(1), id: PICKED_IDS, picked: true },
			...Array.from({ length: KEEP + 5 }, (_, i) => ({
				...response(i + 2),
				id: i
			}))
		].reduce<Capture[]>(withRelayed, []);
		expect(panel.filter((c) => c.picked)).toHaveLength(1);
	});

	it('shows a picked block or a response that is no data as its text', () => {
		const prose =
			'Our current prices, updated weekly.\nAsk us about bulk orders.';
		const base = {
			id: PICKED_IDS,
			method: 'Picked',
			url: 'https://shop.test/',
			status: 200,
			text: prose,
			at: 1,
			count: 1
		};
		// Its lines as written: no format option, which would join them into one.
		const asText = summarize({ ...base, picked: true });
		expect(asText).toMatchObject({ rows: 0, text: true });
		expect(asText.reader.shown.value).toBe(prose);
		expect(asText.reader.shown.comments).toBeUndefined();
		// From a code block or text box: as code, its spacing kept.
		expect(
			summarize({ ...base, picked: true, code: true }).reader.shown.comments
		).toEqual({ $: { format: 'code' } });
		expect(
			summarize({ ...base, id: 0, method: 'GET' }).reader.shown
		).toMatchObject({
			value: prose,
			comments: { $: { format: 'text' } }
		});
		// Text that is data stays data, picked or not.
		expect(
			summarize({
				...base,
				picked: true,
				text: 'status,amount\nshipped,12.5\nopen,3'
			})
		).toMatchObject({
			reader: { shown: { value: [{ status: 'shipped', amount: 12.5 }, {}] } }
		});
		// YAML only by its name or content type: a block with neither that reads as YAML is still text.
		const yaml = 'status: shipped\namount: 12.5';
		expect(
			summarize({ ...base, picked: true, text: yaml }).reader.shown.value
		).toBe(yaml);
		expect(
			summarize({
				...base,
				id: 0,
				method: 'GET',
				url: 'https://shop.test/api/order',
				text: yaml,
				type: 'application/yaml; charset=utf-8'
			}).reader.shown.value
		).toEqual({ status: 'shipped', amount: 12.5 });
	});

	it('reads a response its content type calls TOML as TOML, whatever its address ends in', () => {
		const toml: Capture = {
			id: 0,
			method: 'GET',
			url: 'https://example.com/api/settings',
			status: 200,
			text: 'msrv = "1.80"\n',
			at: 1,
			count: 1,
			type: 'application/toml'
		};
		expect(readName(toml)).toBe('settings.toml');
		expect(summarize(toml).reader.shown.value).toEqual({ msrv: '1.80' });
		expect(TEXT_DOCUMENT.test('application/toml')).toBe(true);
	});

	it('reads a CSV response of one column as a table; an error sent as JSON under its type as JSON', () => {
		const csv = (text: string): Capture => ({
			id: 0,
			method: 'GET',
			url: 'https://example.com/api/export',
			status: 200,
			text,
			at: 1,
			count: 1,
			type: 'text/csv'
		});
		expect(readName(csv('sku\nA-1\n'))).toBe('export.csv');
		expect(summarize(csv('sku\nA-1\nA-2\n'))).toMatchObject({
			rows: 2,
			reader: { shown: { value: [{ sku: 'A-1' }, { sku: 'A-2' }] } }
		});
		expect(summarize(csv('{"error":"expired"}')).reader.shown.value).toEqual({
			error: 'expired'
		});
	});

	it("reads a block picked on a page that shows one data file as that file: a repository's clippy.toml", () => {
		const picked = (url: string, text: string): Capture => ({
			id: PICKED_IDS,
			method: 'Picked',
			url,
			status: 200,
			text,
			at: 1,
			count: 1,
			picked: true
		});
		// Flat keys: TOML only by the page's name, which the block takes.
		const flat = 'avoid-breaking-exported-api = false\nmsrv = "1.80"\n';
		const blob = 'https://github.com/o/r/blob/main/clippy.toml';
		expect(readName(picked(blob, flat))).toBe('clippy.toml');
		expect(summarize(picked(blob, flat)).reader.shown.value).toEqual({
			'avoid-breaking-exported-api': false,
			msrv: '1.80'
		});
		// A rendered markdown page holds blocks of other kinds: they keep no name.
		expect(
			readName(picked('https://github.com/o/r/blob/main/README.md', flat))
		).toBeUndefined();
		expect(readName(picked('https://shop.test/prices', flat))).toBeUndefined();
	});

	it('has the panel open the block picked last, over any list the page loaded', () => {
		const at = (
			id: number,
			t: number,
			extra: Partial<Capture> = {}
		): Capture => ({
			id,
			method: 'GET',
			url: `https://shop.test/api/${id}`,
			status: 200,
			text: '[{"a":1},{"a":2}]',
			at: t,
			count: 1,
			...extra
		});
		const first = at(PICKED_IDS, 1, { picked: true, text: 'a: 1' });
		const second = at(PICKED_IDS - 1, 2, { picked: true, text: 'b: 2' });
		const list = at(0, 3);
		const all = [first, second, list];
		const summaries = new Map(all.map((c) => [c.id, summarize(c)]));
		expect(pick(all, summaries)).toBe(second);
		// Picked again: newer than the other, though listed before it.
		const again = { ...first, at: 4 };
		expect(pick([second, again, list], summaries)).toBe(again);
		expect(pick([list], summaries)).toBe(list);
	});
});

describe('the manifest', () => {
	const manifest = JSON.parse(script('manifest.json')) as {
		permissions: string[];
		host_permissions?: string[];
		optional_host_permissions: string[];
		content_scripts?: unknown[];
		icons: Record<string, string>;
	};

	// The Chrome Web Store takes its store icon from the zip: 128 px, the artwork at 96 (scripts/icons.ts).
	it('names its icons, a 128 px one among them, each a file it ships', () => {
		expect(Object.keys(manifest.icons)).toContain('128');
		for (const path of Object.values(manifest.icons))
			expect(() =>
				readFileSync(new URL(`../public/${path}`, import.meta.url))
			).not.toThrow();
	});

	it('asks for no site at install: sites are granted one by one, or all, by the person', () => {
		expect(manifest.host_permissions).toBeUndefined();
		expect(manifest.content_scripts).toBeUndefined();
		expect(manifest.optional_host_permissions).toEqual(EVERY_SITE);
		expect(manifest.permissions).not.toContain('tabs');
	});

	it('asks for exactly the permissions security.md lists', () => {
		expect([...manifest.permissions].sort()).toEqual([
			'activeTab',
			'contextMenus',
			'scripting',
			'sidePanel',
			'storage'
		]);
	});
});

describe('sitePattern', () => {
	it("grants a page's whole site, and nothing off the web", () => {
		expect(sitePattern('https://shop.test/admin?x=1')).toBe(
			'https://shop.test/*'
		);
		expect(sitePattern('http://localhost:5317/')).toBe(
			'http://localhost:5317/*'
		);
		expect(sitePattern('chrome://extensions/')).toBeUndefined();
		expect(sitePattern('file:///C:/orders.json')).toBeUndefined();
		expect(sitePattern(undefined)).toBeUndefined();
	});
});
