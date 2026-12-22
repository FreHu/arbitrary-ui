import { linkSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TempFolder } from './files-testing';
import { emit } from './output';

const folder = new TempFolder();
const stdout = () => {
	const said: string[] = [];
	vi.spyOn(process.stdout, 'write').mockImplementation(
		(s) => said.push(String(s)) > 0
	);
	vi.spyOn(console, 'log').mockImplementation(
		(s: unknown) => void said.push(String(s))
	);
	return said;
};
afterEach(() => vi.restoreAllMocks());

describe('emit', () => {
	it('prints without -o and with -o -, else writes the file and prints its path', () => {
		const said = stdout();
		expect(emit('a', undefined)).toBeUndefined();
		expect(emit(['b', 'c'], '-')).toBeUndefined();
		const out = join(dirname(folder.write({ 'x.json': '1' })), 'out.json');
		expect(emit(['d', 'é'], out)).toBe(out);
		expect(said).toEqual(['a', 'b', 'c', out]);
		expect(readFileSync(out, 'utf8')).toBe('dé');
	});

	it('refuses the data file, by a link too, and leaves it as it is', () => {
		stdout();
		const path = folder.write({ 'x.json': 'data' });
		const link = join(dirname(path), 'link.json');
		linkSync(path, link);
		for (const out of [path, link])
			expect(() => emit('copy', out, path)).toThrow('that is the data file');
		expect(readFileSync(path, 'utf8')).toBe('data');
	});
});
