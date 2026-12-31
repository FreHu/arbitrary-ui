import { base64ToBytes } from '@arbitrary-ui/core/infer/formats/base64';
import { beforeEach, describe, expect, it } from 'vitest';
import { NamedFiles } from './named-files.svelte.ts';
import { packed } from './packed-testing';
import type { FilePart } from './protocol';
import { Reader } from './reader';

/** Holds the files of a made-up folder, and what was asked for. */
const FILES: Record<string, string> = { 'a.png': 'A', '../b ř.csv': 'B' };
let asked: string[];
let calls: string[][];
/** Tells whether the chat app serves the page addresses no tool names. */
let serves: boolean;
let named: NamedFiles;

beforeEach(() => {
	asked = [];
	calls = [];
	serves = true;
	const part = async (path: string): Promise<FilePart> =>
		path in FILES
			? { version: '1', parts: 1, chunk: await packed(FILES[path]) }
			: { refused: path === 'big.png' ? 'tooLarge' : 'missing' };
	const reader = new Reader({
		readResource: async <T>(uri: string) => {
			if (!serves) throw new Error('Resource unavailable: read_failed');
			const base64 = uri
				.split('/')[5]
				.replaceAll('-', '+')
				.replaceAll('_', '/');
			const path = new TextDecoder().decode(base64ToBytes(base64));
			asked.push(path);
			return (await part(path)) as T;
		},
		callTool: async <T>(_: string, args: object) => {
			const { files } = args as { files: string[] };
			calls.push(files);
			const all = [...files, 'orders.aui.json'];
			const found = await Promise.all(
				all.map(async (p) => [p, await part(p)] as const)
			);
			return { files: Object.fromEntries(found) } as T;
		}
	});
	named = new NamedFiles(reader);
});
const textOf = async (path: string) => (await named.read(path))?.text();

describe('NamedFiles', () => {
	it('reads each file once, as it is asked for, whatever its name', async () => {
		expect(await textOf('../b ř.csv')).toBe('B');
		expect(await textOf('../b ř.csv')).toBe('B');
		expect(await textOf('none.png')).toBeUndefined();
		expect(asked).toEqual(['../b ř.csv', 'none.png']);
		expect(calls).toEqual([]);
	});

	it('waits for the reader where each read may be asked about, then loads all at once', async () => {
		serves = false;
		const files = [textOf('a.png'), textOf('../b ř.csv'), textOf('none.png')];
		const big = expect(textOf('big.png')).rejects.toThrow(/too large/);
		await expect.poll(() => named.waiting).toBe(4);
		expect(calls).toEqual([]);
		await named.load();
		expect(await Promise.all(files)).toEqual(['A', 'B', undefined]);
		await big;
		expect(named.waiting).toBe(0);
		// What came with them isn't asked for again.
		expect(await textOf('orders.aui.json')).toBeUndefined();
		expect(calls).toHaveLength(1);
		expect(named.waiting).toBe(0);
	});
});
