// hook.js and relay.js run in the page as plain scripts and can't import capture.ts: these run
// them on stand-in globals and check they capture what the panels' TypeScript does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isJson, KEEP, MAX_BYTES, withCapture, type Capture } from './capture';

const script = (name: string) =>
	readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');

/** hook.js over a stand-in fetch: what it posts for one response. */
async function hooked(type: string, body: string) {
	const posted: unknown[] = [];
	const win = {
		fetch: async () => ({
			url: 'https://example.com/api',
			status: 200,
			headers: { get: () => type },
			clone: () => ({ text: async () => body })
		}),
		postMessage: (m: unknown) => posted.push(m)
	};
	class XMLHttpRequest {
		open() {}
	}
	new Function('window', 'location', 'XMLHttpRequest', script('hook.js'))(
		win,
		{ origin: 'https://example.com' },
		XMLHttpRequest
	);
	await win.fetch();
	await new Promise((r) => setTimeout(r));
	return posted.length > 0;
}

/** relay.js's list after these responses arrive from hook.js. */
function relayed(responses: Omit<Capture, 'id' | 'count'>[]): Capture[] {
	let onMessage: (e: { source: unknown; data: unknown }) => void = () => {};
	let onList: (
		msg: unknown,
		sender: unknown,
		reply: (r: unknown) => void
	) => void = () => {};
	const win = {
		addEventListener: (_: string, f: typeof onMessage) => (onMessage = f)
	};
	const chrome = {
		runtime: {
			sendMessage: () => Promise.resolve(),
			onMessage: { addListener: (f: typeof onList) => (onList = f) }
		}
	};
	new Function('window', 'chrome', 'location', script('relay.js'))(
		win,
		chrome,
		{
			href: 'https://example.com/'
		}
	);
	for (const r of responses)
		onMessage({ source: win, data: { arbitraryUi: 'capture', ...r } });
	let captures: Capture[] = [];
	onList(
		{ type: 'list' },
		{},
		(r) => (captures = (r as { captures: Capture[] }).captures)
	);
	return captures;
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
			expect(await hooked(type, '{}'), type).toBe(isJson(type));
	});

	it('takes bodies up to MAX_BYTES', async () => {
		expect(await hooked('application/json', 'x'.repeat(MAX_BYTES))).toBe(true);
		expect(await hooked('application/json', 'x'.repeat(MAX_BYTES + 1))).toBe(
			false
		);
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
		expect(relayed(responses)).toEqual(expected);
	});
});
