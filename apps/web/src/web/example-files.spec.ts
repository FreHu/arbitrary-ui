import { describe, expect, it } from 'vitest';
import { exampleFile } from './example-files';

const blob = new Blob(['x']);
const example = { beside: { 'a.png': async () => blob } };

describe('exampleFile', () => {
	it('finds a file by its name, with or without a leading ./', async () => {
		expect(await exampleFile(example, 'a.png')).toBe(blob);
		expect(await exampleFile(example, './a.png')).toBe(blob);
	});

	it('gives undefined for a file the example lacks, or no example', () => {
		expect(exampleFile(example, 'b.png')).toBeUndefined();
		expect(exampleFile(undefined, 'a.png')).toBeUndefined();
		expect(exampleFile({}, 'a.png')).toBeUndefined();
	});
});
