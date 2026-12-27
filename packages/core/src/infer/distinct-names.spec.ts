import { describe, expect, it } from 'vitest';
import { distinctNames } from './distinct-names';

const files = (...paths: string[]) => paths.map((path) => ({ path }));

describe('distinctNames', () => {
	it.each<[string, string[], string[]]>([
		['names that differ stay', ['/a/x.png', '/b/y.png'], ['x.png', 'y.png']],
		[
			'a folder each',
			['/srv/staging/config.json', '/srv/prod/config.json'],
			['staging/config.json', 'prod/config.json']
		],
		[
			'as many folders as it takes, for each file alone',
			['/a/en/app.json', '/b/en/app.json', '/b/de/app.json', '/b/logo.png'],
			['a/en/app.json', 'b/en/app.json', 'de/app.json', 'logo.png']
		],
		[
			'a path that is the end of the other',
			['/logo.png', '/a/logo.png'],
			['logo.png', 'a/logo.png']
		],
		[
			'a name that already looks numbered',
			['/a/logo.png', '/b/logo.png', '/c/logo (1).png'],
			['a/logo.png', 'b/logo.png', 'logo (1).png']
		],
		[
			'two drives of Windows',
			['/c:/art/logo.png', '/d:/art/logo.png'],
			['c/art/logo.png', 'd/art/logo.png']
		],
		[
			'one path twice, numbered past a name that is there',
			['/a/logo.png', '/a/logo.png', '/b/logo (2).png'],
			['logo.png', 'logo (3).png', 'logo (2).png']
		]
	])('%s', (_, paths, names) => {
		expect(distinctNames(files(...paths))).toEqual(names);
	});

	it('names two machines’ files by the machine', () => {
		expect(
			distinctNames([
				{ path: '/x/a.png', authority: 'one' },
				{ path: '/x/a.png', authority: 'two' }
			])
		).toEqual(['one/x/a.png', 'two/x/a.png']);
	});

	it('names a file and its old version by the versions', () => {
		const [old, now] = [
			{ path: '/a/logo.png', version: 'Last commit' },
			{ path: '/a/logo.png', version: 'Working tree' }
		];
		expect(distinctNames([old, now])).toEqual([
			'logo (Last commit).png',
			'logo (Working tree).png'
		]);
		// Moved to another folder it is still its old version.
		expect(distinctNames([{ ...old, path: '/b/logo.png' }, now])).toEqual([
			'logo (Last commit).png',
			'logo (Working tree).png'
		]);
		// Beside another file of the name, by the folder too.
		expect(
			distinctNames([
				old,
				now,
				{ path: '/b/logo.png', version: 'Working tree' }
			])
		).toEqual([
			'a/logo (Last commit).png',
			'a/logo (Working tree).png',
			'b/logo.png'
		]);
	});
});
