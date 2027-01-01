// Reads the state a Nuxt page writes into itself (`<script id="__NUXT_DATA__">`). Nuxt writes it with
// devalue: JSON, but flattened, every value an index into one list, so that shared and circular values
// and types JSON lacks (dates, maps, Vue's refs) survive. devalue reads it back; what it gives is then
// made plain JSON for the viewer.
import { unflatten } from 'devalue';
import { pointerOf } from '../guards';
import { parseStrictJson } from '../json';
import { setOwn } from '../record';

/**
 * Lists the types Nuxt's own reducers write (its `revive-payload` plugins): each wraps one value, which
 * stands for it here. An app's own `definePayloadReducer` types are learned from devalue's error.
 */
const NUXT_TYPES = [
	'NuxtError',
	'EmptyShallowRef',
	'EmptyRef',
	'ShallowRef',
	'ShallowReactive',
	'Ref',
	'Reactive',
	'Island'
];

/** Gives an empty ref's value: Nuxt writes `_` for undefined, `0n` for a zero bigint, else JSON. */
function emptyRef(v: unknown): unknown {
	if (v === '_') return null;
	if (v === '0n') return '0';
	if (typeof v !== 'string') return v;
	try {
		return parseStrictJson(v);
	} catch {
		return v;
	}
}

/** Bounds how many of an app's own types are learned before giving up. */
const MAX_OWN_TYPES = 20;

/** Holds a Nuxt page's state as plain JSON, and each `useAsyncData` / `useFetch` result in it by its key. */
export interface NuxtPayload {
	state: unknown;
	data: { key: string; value: unknown }[];
}

/**
 * Reads a Nuxt payload's text into plain JSON: Vue's refs as their values, dates as ISO text, a map as
 * an object (as `[key, value]` pairs when a key isn't text), a set as a list. A value met again is a
 * `{ "$ref": "#/…" }` to where it showed first, as the viewer follows a JSON Pointer. Undefined when
 * the text isn't a devalue payload.
 */
export function nuxtPayload(text: string): NuxtPayload | undefined {
	let flat: unknown;
	try {
		flat = parseStrictJson(text);
	} catch {
		return undefined;
	}
	if (!Array.isArray(flat) || !flat.length) return undefined;
	const revivers: Record<string, (v: unknown) => unknown> = {};
	for (const type of NUXT_TYPES)
		setOwn(
			revivers,
			type,
			type.startsWith('Empty') ? emptyRef : (v: unknown) => v
		);
	// An app's own bigint stays text; a bigint left over is a long integer of the payload's JSON.
	revivers.BigInt = (v) => String(v);
	for (let tries = 0; tries <= MAX_OWN_TYPES; tries++) {
		let value: unknown;
		try {
			value = unflatten(flat, revivers);
		} catch (e) {
			const own = e instanceof Error && /^Unknown type (.+)$/.exec(e.message);
			if (!own) return undefined;
			setOwn(revivers, own[1], (v: unknown) => v);
			continue;
		}
		// Each result is plain on its own, so its `$ref`s point inside it.
		const data =
			value && typeof value === 'object' && 'data' in value
				? value.data
				: undefined;
		return {
			state: plain(value),
			data:
				data && typeof data === 'object' && !Array.isArray(data)
					? Object.entries(data).map(([key, v]) => ({ key, value: plain(v) }))
					: []
		};
	}
	return undefined;
}

/** Makes devalue's value plain JSON, as nuxtPayload says. */
function plain(root: unknown): unknown {
	const seen = new Map<object, (string | number)[]>();
	const walk = (v: unknown, path: (string | number)[]): unknown => {
		if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
		if (v === undefined) return null;
		if (v === null || typeof v !== 'object') return v;
		const first = seen.get(v);
		if (first) return { $ref: `#${pointerOf(first)}` };
		seen.set(v, path);
		if (v instanceof Date)
			return Number.isNaN(v.getTime()) ? null : v.toISOString();
		if (v instanceof RegExp || v instanceof URL || v instanceof URLSearchParams)
			return String(v);
		if (v instanceof Set) return [...v].map((x, i) => walk(x, [...path, i]));
		if (v instanceof Map) {
			const entries = [...v];
			return entries.every(([k]) => typeof k === 'string')
				? Object.fromEntries(
						entries.map(([k, x]) => [k, walk(x, [...path, k])])
					)
				: entries.map(([k, x], i) => [
						walk(k, [...path, i, 0]),
						walk(x, [...path, i, 1])
					]);
		}
		if (ArrayBuffer.isView(v))
			return v instanceof DataView
				? null
				: Array.from(v as unknown as ArrayLike<number | bigint>);
		if (v instanceof ArrayBuffer) return null;
		if (Array.isArray(v)) return Array.from(v, (x, i) => walk(x, [...path, i]));
		const out: Record<string, unknown> = {};
		for (const k of Object.keys(v))
			setOwn(out, k, walk((v as Record<string, unknown>)[k], [...path, k]));
		return out;
	};
	return walk(root, []);
}
