import { describe, expect, it } from 'vitest';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { sourceAt } from './sources';

const files = [
	{ name: 'appsettings.Production.json', text: '{ "pool": 20 }' },
	{ name: 'appsettings.yaml', text: 'pool: 5\nname: base\n' }
];

describe('sourceAt', () => {
	const combined = combineFiles(files);
	const at = (path: (string | number)[]) => {
		const hit = sourceAt(combined, files, path);
		return (
			hit && [
				hit.index,
				files[hit.index].text.slice(hit.range?.start, hit.range?.end)
			]
		);
	};

	it('finds a value under a file’s key in that file’s own text, YAML too', () => {
		expect(at(['appsettings.Production', 'pool'])).toEqual([0, '"pool": 20']);
		expect(at(['appsettings', 'name'])).toEqual([1, 'name: base']);
	});

	it('maps a lone file’s paths as they are', () => {
		const one = [files[1]];
		const hit = sourceAt(combineFiles(one), one, ['pool']);
		expect(hit?.index).toBe(0);
		expect(one[0].text.slice(hit!.range!.start, hit!.range!.end)).toBe(
			'pool: 5'
		);
	});

	it('finds nothing under a key no file has', () => {
		expect(at(['nowhere', 'pool'])).toBeUndefined();
	});
});
