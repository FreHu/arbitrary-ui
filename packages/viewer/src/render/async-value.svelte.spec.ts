import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AsyncValue, type AsyncValueOptions } from './async-value.svelte';

/** Makes a promise to settle by hand, in any order. */
function deferred<T>() {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const settle = () => new Promise((r) => setTimeout(r));

/**
 * Loads from `input.key` through work the spec settles by key (`resolve`, `reject`), noting each value
 * freed in `disposed`. `destroy` ends it, as a component going.
 */
function loading(options: Omit<AsyncValueOptions<string>, 'dispose'> = {}) {
	const input = $state<{ key?: string }>({ key: 'a' });
	const works = new Map<string, ReturnType<typeof deferred<string>>>();
	const disposed: string[] = [];
	let value!: AsyncValue<string>;
	const destroy = $effect.root(() => {
		value = new AsyncValue(
			() => {
				const key = input.key;
				if (key === undefined) return undefined;
				const d = deferred<string>();
				works.set(key, d);
				return d.promise;
			},
			{ ...options, dispose: (v) => disposed.push(v) }
		);
	});
	flushSync();
	/** Asks for `key` in place of what was asked. */
	const ask = (key?: string) => {
		input.key = key;
		flushSync();
	};
	/** Settles the work for `key` with its value in capitals, and waits for it to show. */
	const resolve = async (key: string) => {
		works.get(key)!.resolve(key.toUpperCase());
		await settle();
	};
	const reject = async (
		key: string,
		why: unknown = new Error('unreadable')
	) => {
		works.get(key)!.reject(why);
		await settle();
	};
	return { value, disposed, ask, resolve, reject, destroy };
}

describe('AsyncValue', () => {
	afterEach(() => vi.restoreAllMocks());

	it('shows the newest load only, when an older one settles after it', async () => {
		const { value, disposed, ask, resolve, destroy } = loading();
		expect(value.pending).toBe(true);
		ask('b');
		await resolve('b');
		expect(value.current).toBe('B');
		await resolve('a');
		expect(value.current).toBe('B');
		expect(value.pending).toBe(false);
		// The late result is freed: nothing holds it.
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('frees the value a newer load replaces, and empties it meanwhile', async () => {
		const { value, disposed, ask, resolve, destroy } = loading();
		await resolve('a');
		ask('b');
		expect(value.current).toBeUndefined();
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('keeps the last value while the next one loads, with `keep`', async () => {
		const { value, disposed, ask, resolve, destroy } = loading({ keep: true });
		await resolve('a');
		ask('b');
		expect([value.current, ...disposed]).toEqual(['A']);
		await resolve('b');
		expect([value.current, ...disposed]).toEqual(['B', 'A']);
		destroy();
	});

	it('empties when nothing is asked for', async () => {
		const { value, disposed, ask, resolve, destroy } = loading({ keep: true });
		await resolve('a');
		ask(undefined);
		expect(value.current).toBeUndefined();
		expect(value.pending).toBe(false);
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('frees the value shown when it goes', async () => {
		const { disposed, resolve, destroy } = loading();
		await resolve('a');
		destroy();
		expect(disposed).toEqual(['A']);
	});

	it('frees a result that arrives after it went', async () => {
		const { value, disposed, resolve, destroy } = loading();
		destroy();
		await resolve('a');
		expect(value.current).toBeUndefined();
		expect(disposed).toEqual(['A']);
	});

	it('holds a failure and says it, as inBackground does', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { value, reject, destroy } = loading();
		const why = new Error('unreadable');
		await reject('a', why);
		expect(value.error).toBe(why);
		expect(value.pending).toBe(false);
		expect(logged).toHaveBeenCalledWith(why);
		destroy();
	});

	it('holds a failure without saying it, with `report: false`', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { value, reject, destroy } = loading({ report: false });
		await reject('a');
		expect(value.error).toBeInstanceOf(Error);
		expect(logged).not.toHaveBeenCalled();
		destroy();
	});

	it('drops the failure of a load no longer wanted', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { value, ask, resolve, reject, destroy } = loading();
		ask('b');
		await reject('a');
		await resolve('b');
		expect(value.error).toBeUndefined();
		expect(value.current).toBe('B');
		expect(logged).not.toHaveBeenCalled();
		destroy();
	});

	it('clears an earlier failure when it loads again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { value, ask, reject, destroy } = loading();
		await reject('a');
		ask('b');
		expect(value.error).toBeUndefined();
		expect(value.pending).toBe(true);
		destroy();
	});
});
