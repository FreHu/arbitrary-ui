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

/** Loads from `input` through work the spec settles, returning the value, its works by input, and the root's teardown. */
function loading(options: AsyncValueOptions<string> = {}) {
	const input = $state({ key: 'a' as string | undefined });
	const works = new Map<string, ReturnType<typeof deferred<string>>>();
	let value!: AsyncValue<string>;
	const destroy = $effect.root(() => {
		value = new AsyncValue(() => {
			const key = input.key;
			if (key === undefined) return undefined;
			const d = deferred<string>();
			works.set(key, d);
			return d.promise;
		}, options);
	});
	flushSync();
	return { input, works, value, destroy };
}

describe('AsyncValue', () => {
	afterEach(() => vi.restoreAllMocks());

	it('shows the newest load only, when an older one settles after it', async () => {
		const disposed: string[] = [];
		const { input, works, value, destroy } = loading({
			dispose: (v) => disposed.push(v)
		});
		expect(value.pending).toBe(true);
		input.key = 'b';
		flushSync();
		works.get('b')!.resolve('B');
		await settle();
		expect(value.current).toBe('B');
		works.get('a')!.resolve('A');
		await settle();
		expect(value.current).toBe('B');
		expect(value.pending).toBe(false);
		// The late result is freed: nothing holds it.
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('frees the value a newer load replaces, and empties it meanwhile', async () => {
		const disposed: string[] = [];
		const { input, works, value, destroy } = loading({
			dispose: (v) => disposed.push(v)
		});
		works.get('a')!.resolve('A');
		await settle();
		input.key = 'b';
		flushSync();
		expect(value.current).toBeUndefined();
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('keeps the last value while the next one loads, with `keep`', async () => {
		const disposed: string[] = [];
		const { input, works, value, destroy } = loading({
			keep: true,
			dispose: (v) => disposed.push(v)
		});
		works.get('a')!.resolve('A');
		await settle();
		input.key = 'b';
		flushSync();
		expect(value.current).toBe('A');
		expect(disposed).toEqual([]);
		works.get('b')!.resolve('B');
		await settle();
		expect(value.current).toBe('B');
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('empties when nothing is asked for', async () => {
		const disposed: string[] = [];
		const { input, works, value, destroy } = loading({
			keep: true,
			dispose: (v) => disposed.push(v)
		});
		works.get('a')!.resolve('A');
		await settle();
		input.key = undefined;
		flushSync();
		expect(value.current).toBeUndefined();
		expect(value.pending).toBe(false);
		expect(disposed).toEqual(['A']);
		destroy();
	});

	it('frees the value shown when it goes', async () => {
		const disposed: string[] = [];
		const { works, destroy } = loading({ dispose: (v) => disposed.push(v) });
		works.get('a')!.resolve('A');
		await settle();
		destroy();
		expect(disposed).toEqual(['A']);
	});

	it('frees a result that arrives after it went', async () => {
		const disposed: string[] = [];
		const { works, value, destroy } = loading({
			dispose: (v) => disposed.push(v)
		});
		destroy();
		works.get('a')!.resolve('A');
		await settle();
		expect(value.current).toBeUndefined();
		expect(disposed).toEqual(['A']);
	});

	it('holds a failure and says it, as inBackground does', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { works, value, destroy } = loading();
		const why = new Error('unreadable');
		works.get('a')!.reject(why);
		await settle();
		expect(value.error).toBe(why);
		expect(value.pending).toBe(false);
		expect(logged).toHaveBeenCalledWith(why);
		destroy();
	});

	it('holds a failure without saying it, with `report: false`', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { works, value, destroy } = loading({ report: false });
		works.get('a')!.reject(new Error('unreadable'));
		await settle();
		expect(value.error).toBeInstanceOf(Error);
		expect(logged).not.toHaveBeenCalled();
		destroy();
	});

	it('drops the failure of a load no longer wanted', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { input, works, value, destroy } = loading();
		input.key = 'b';
		flushSync();
		works.get('a')!.reject(new Error('unreadable'));
		works.get('b')!.resolve('B');
		await settle();
		expect(value.error).toBeUndefined();
		expect(value.current).toBe('B');
		expect(logged).not.toHaveBeenCalled();
		destroy();
	});

	it('clears an earlier failure when it loads again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { input, works, value, destroy } = loading();
		works.get('a')!.reject(new Error('unreadable'));
		await settle();
		input.key = 'b';
		flushSync();
		expect(value.error).toBeUndefined();
		expect(value.pending).toBe(true);
		destroy();
	});
});
