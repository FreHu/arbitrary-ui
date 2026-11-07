// hook.js and relay.js run in the page as plain scripts and can't import capture.ts: these run
// them on stand-in globals and check they capture what the panels' TypeScript does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	isJson,
	KEEP,
	MAX_BYTES,
	MAX_STORED,
	WATCH_PORT,
	withCapture,
	withMissed,
	withRelayed,
	type Capture,
	type Missed,
	type RelayMessage
} from './capture';

const script = (name: string) =>
	readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');

type Listener = (e: { source: unknown; data: unknown }) => void;

/** hook.js over a stand-in fetch, told `watch` first unless undefined: what it posts for one response. */
async function hooked(type: string, body: string, watch?: boolean) {
	const posted: { arbitraryUi: string; text?: string; size?: number }[] = [];
	const listeners: Listener[] = [];
	const win = {
		fetch: async () => ({
			url: 'https://example.com/api',
			status: 200,
			headers: {
				get: (h: string) => (h === 'content-type' ? type : String(body.length))
			},
			clone: () => ({ text: async () => body })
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
	if (watch !== undefined)
		for (const f of listeners)
			f({ source: win, data: { arbitraryUi: 'watch', on: watch } });
	await win.fetch();
	await new Promise((r) => setTimeout(r));
	return posted;
}

const captured = async (type: string, body: string) =>
	(await hooked(type, body, true)).some((m) => m.arbitraryUi === 'capture');

/** relay.js after these messages from hook.js, as a panel connecting then sees it. */
function relayed(messages: object[]) {
	let onMessage: Listener = () => {};
	let onConnect: (port: unknown) => void = () => {};
	const win = {
		addEventListener: (_: string, f: Listener) => (onMessage = f),
		postMessage: () => {}
	};
	const chrome = {
		runtime: {
			sendMessage: () => Promise.resolve(false),
			onConnect: { addListener: (f: typeof onConnect) => (onConnect = f) }
		}
	};
	new Function('window', 'chrome', 'location', script('relay.js'))(
		win,
		chrome,
		{
			href: 'https://example.com/',
			origin: 'https://example.com'
		}
	);
	const connect = () => {
		const got: RelayMessage[] = [];
		onConnect({
			name: WATCH_PORT,
			postMessage: (m: RelayMessage) => got.push(m),
			onDisconnect: { addListener: () => {} }
		});
		return got;
	};
	// A panel watching all along: what it holds from the stream.
	const live = connect();
	for (const data of messages) onMessage({ source: win, data });
	// A panel opening now: what relay.js holds.
	const got = connect();
	const hello = got[0] as Extract<RelayMessage, { type: 'hello' }>;
	const captures = (ms: RelayMessage[]) =>
		ms.flatMap((m) => (m.type === 'capture' ? [m.capture] : []));
	return {
		missed: hello.missed,
		captures: captures(got),
		panel: captures(live).reduce<Capture[]>(withRelayed, [])
	};
}

describe('hook.js', () => {
	it('takes the content types isJson does', async () => {
		for (const type of [
			'application/json',
			'application/json; charset=utf-8',
			'application/problem+json',
			'text/x-json',
			'text/html',
			'application/jsonp',
			''
		])
			expect(await captured(type, '{}'), type).toBe(isJson(type));
	});

	it('takes bodies up to MAX_BYTES', async () => {
		expect(await captured('application/json', 'x'.repeat(MAX_BYTES))).toBe(
			true
		);
		expect(await captured('application/json', 'x'.repeat(MAX_BYTES + 1))).toBe(
			false
		);
	});

	it('reads no body while no panel watches: only what was loaded', async () => {
		expect(await hooked('application/json', '{"a":1}', false)).toEqual([
			expect.objectContaining({ arbitraryUi: 'missed', size: 7 })
		]);
		expect(
			(await hooked('application/json', '{"a":1}', false))[0]
		).not.toHaveProperty('text');
	});

	it('reads bodies before relay.js has said, as a panel may be waiting', async () => {
		expect(await hooked('application/json', '{}')).toEqual([
			expect.objectContaining({ arbitraryUi: 'capture', text: '{}' })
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

	it('lists what it missed as withMissed does', () => {
		const responses = Array.from({ length: 2 * KEEP }, (_, i) => ({
			method: 'GET',
			url: `https://example.com/${i % 3 ? `poll/${i % 5}` : `once/${i}`}`,
			status: 200,
			size: i,
			at: i
		}));
		const expected = responses.reduce<Missed[]>(withMissed, []);
		expect(expected.some((m) => m.count > 1)).toBe(true);
		expect(
			relayed(responses.map((r) => ({ arbitraryUi: 'missed', ...r }))).missed
		).toEqual(expected);
	});
});
