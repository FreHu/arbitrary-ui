import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { KeptSchemas, type KeptSchema } from './kept-schemas';

const root = mkdtempSync(join(tmpdir(), 'arbitrary-ui-schemas-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const url = 'https://example.com/s.json';
const kept: KeptSchema = {
	url,
	from: url,
	text: '{}',
	etag: '"1"',
	checked: 5
};

describe('KeptSchemas', () => {
	it('gives a copy back after a restart, by the address asked for', async () => {
		const dir = join(root, 'a', 'schemas');
		await new KeptSchemas(dir).write(kept);
		const again = new KeptSchemas(dir);
		expect(await again.read(url)).toEqual(kept);
		expect(await again.read('https://example.com/other.json')).toBeUndefined();
		expect(readdirSync(dir)).toHaveLength(1);
	});

	it('leaves out a damaged file', async () => {
		const dir = join(root, 'b');
		await new KeptSchemas(dir).write(kept);
		writeFileSync(join(dir, readdirSync(dir)[0]), '{"url": "https://ex');
		expect(await new KeptSchemas(dir).read(url)).toBeUndefined();
	});
});
