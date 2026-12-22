import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withInput } from './stdin-file';

describe('withInput', () => {
	it('resolves a normal path without reading stdin', async () => {
		let read = false;
		const got = await withInput(
			'select',
			'orders.json',
			{},
			async (path) => path,
			() => {
				read = true;
				return Buffer.alloc(0);
			}
		);
		expect(read).toBe(false);
		expect(got).toBe(resolve('orders.json'));
	});

	it('writes stdin bytes to a clean temp file and removes the folder afterwards', async () => {
		const payload = Buffer.from('[{"id":1}]', 'utf8');
		let seenPath = '';
		await withInput(
			'export',
			'-',
			{},
			async (path) => {
				seenPath = path;
				expect(readFileSync(path)).toEqual(payload);
			},
			() => payload
		);
		expect(seenPath).toMatch(/stdin$/);
		expect(existsSync(dirname(seenPath))).toBe(false);
	});

	it('removes the temp folder even when the callback throws', async () => {
		let seenPath = '';
		await expect(
			withInput(
				'select',
				'-',
				{},
				async (path) => {
					seenPath = path;
					throw new Error('boom');
				},
				() => Buffer.from('{}')
			)
		).rejects.toThrow('boom');
		expect(existsSync(dirname(seenPath))).toBe(false);
	});

	it('refuses reading stdin twice when a flag also uses -', async () => {
		for (const flags of [{ options: '-' }, { schema: '-' }, { css: '-' }]) {
			await expect(
				withInput(
					'export',
					'-',
					flags,
					async () => undefined,
					() => Buffer.from('{}')
				)
			).rejects.toThrow(/only one input can come from stdin/);
		}
	});
});
