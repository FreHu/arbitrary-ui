import { isPositional } from '@arbitrary-ui/core/infer/shape';
import { formatBytes } from '@arbitrary-ui/core/infer/values';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';

export interface Capture {
	id: number;
	method: string;
	url: string;
	status: number;
	text: string;
	at: number;
	/** How many times the page loaded this exact response. */
	count: number;
}

/** How many captures a panel keeps. relay.js keeps as many; capture.spec.ts checks it. */
export const KEEP = 40;

/** A response body longer than this isn't captured. hook.js has the same; capture.spec.ts checks it. */
export const MAX_BYTES = 20 * 1024 * 1024;

/** A content type with JSON in it: `application/json`, `application/problem+json`. */
export const JSON_TYPE = /\bjson\b|\+json/i;
export const isJson = (type?: string | null) => JSON_TYPE.test(type ?? '');

/**
 * The list with one more response, newest last. A response the page loaded before, same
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
		? { ...same, status: r.status, at: r.at, count: same.count + 1 }
		: { ...r, id: nextId(), count: 1 };
	return [...list.filter((c) => c !== same), capture].slice(-KEEP);
}

/** relay.js's answer to `{ type: 'list' }`: the tab's page and what it captured there. */
export interface CaptureList {
	page: string;
	captures: Capture[];
}

export interface Summary {
	value: unknown;
	/** Items in the response's list: the array itself, or its biggest array field. */
	rows: number;
	/** Fields by position, no names (see isPositional): never opened unasked. */
	positional?: boolean;
	/** How the JSON was wrapped (a guard, chunk lengths), when it wasn't bare. */
	framing?: string;
	error?: string;
}

export function summarize(c: Capture): Summary {
	try {
		const { value, framing } = parseResponse(c.text);
		if (Array.isArray(value) && isPositional(value))
			return { value, rows: 0, positional: true, framing };
		return { value, rows: rowCount(value), framing };
	} catch (e) {
		return { value: undefined, rows: 0, error: (e as Error).message };
	}
}

/** `{ data: [...], total }` counts as a list as much as a bare array does. */
export function rowCount(value: unknown): number {
	if (Array.isArray(value)) return value.length;
	if (value === null || typeof value !== 'object') return 0;
	let most = 0;
	for (const v of Object.values(value))
		if (Array.isArray(v)) most = Math.max(most, v.length);
	return most;
}

/** What the picker should open: the newest list, else the newest response with field names. */
export function pick(
	captures: Capture[],
	summaries: Map<number, Summary>
): Capture | undefined {
	const newest = [...captures].reverse();
	return (
		newest.find((c) => (summaries.get(c.id)?.rows ?? 0) >= 2)
		?? newest.find((c) => !summaries.get(c.id)?.positional)
	);
}

/**
 * A URL split for a one-line label: the last path segment is the part that tells requests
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
		return { lead: '', name: url, query: '' };
	}
}

/** A response's size as cells show sizes: "12.3 KB". */
export const size = (text: string) => formatBytes(text.length);
