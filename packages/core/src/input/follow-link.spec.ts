import { describe, expect, it, vi } from 'vitest';
import {
	followLink,
	placeOfLink,
	type LinkDisk,
	type LinkHost
} from './follow-link';

/** Builds a folder's reader from the paths in it, a folder's with a `/` at its end. */
const disk = (...paths: string[]): LinkDisk => {
	const bare = paths.map((p) => p.replace(/\/$/, ''));
	return {
		find(path) {
			const found = bare.filter((p) => p.toLowerCase() === path.toLowerCase());
			if (!found.length) return Promise.resolve(undefined);
			return Promise.resolve(
				found.length > 1 ? { several: found } : { path: found[0] }
			);
		},
		kindAt: (path) => {
			if (paths.includes(`${path}/`)) return Promise.resolve('folder');
			return Promise.resolve(paths.includes(path) ? 'file' : undefined);
		}
	};
};

const FILES = disk(
	'Docs/',
	'Docs/Setup.md',
	'README.md',
	'readme.md',
	'backup.zip'
);

describe('placeOfLink', () => {
	it('takes the path as written in the listing, with the heading', async () => {
		expect(await placeOfLink('', 'docs/setup.md#install', FILES)).toEqual({
			kind: 'file',
			path: 'Docs/Setup.md',
			fragment: 'install'
		});
		expect(await placeOfLink('Docs', 'new.md', FILES)).toEqual({
			kind: 'missing',
			path: 'Docs/new.md'
		});
		expect(await placeOfLink('', 'docs/', FILES)).toEqual({
			kind: 'folder',
			path: 'Docs'
		});
	});

	it('says when it leads out, to several, to the root or nowhere', async () => {
		expect(await placeOfLink('', '../x.md', FILES)).toEqual({
			kind: 'outside'
		});
		expect(await placeOfLink('', 'Readme.md', FILES)).toEqual({
			kind: 'several',
			paths: ['README.md', 'readme.md']
		});
		expect(await placeOfLink('Docs', '..', FILES)).toEqual({
			kind: 'folder',
			path: ''
		});
		expect(await placeOfLink('', 'https://x.org', FILES)).toEqual({
			kind: 'missing'
		});
	});
});

describe('followLink', () => {
	const open = (path: string, fragment?: string) =>
		Promise.resolve({ path, fragment });
	const shut: LinkHost<{ path: string }> = {
		open,
		openOther: 'never',
		showFolder: 'never',
		makeMissing: 'never'
	};

	it('has the host open a file, and says why anything else stays shut', async () => {
		const follow = (href: string) => followLink('', href, FILES, shut);
		expect(await follow('docs/setup.md#a')).toEqual({
			path: 'Docs/Setup.md',
			fragment: 'a'
		});
		expect(await follow('backup.zip')).toEqual({ notShown: true });
		expect(await follow('docs')).toEqual({ folder: true });
		expect(await follow('new.md')).toEqual({ missing: true });
		expect(await follow('../x.md')).toEqual({ outside: true });
		expect(await follow('Readme.md')).toEqual({
			several: ['README.md', 'readme.md']
		});
	});

	it('leaves the rest to a host that has a place for it', async () => {
		const makeMissing = vi.fn(
			() => () => Promise.resolve({ made: true } as const)
		);
		const follow = (href: string) =>
			followLink('', href, FILES, {
				open,
				openOther: open,
				showFolder: () => Promise.resolve(true),
				makeMissing
			});
		expect(await follow('backup.zip')).toEqual({ path: 'backup.zip' });
		expect(await follow('docs')).toEqual({ folder: true, revealed: true });
		const missing = await follow('new.md#a');
		expect('create' in missing && (await missing.create?.())).toEqual({
			made: true
		});
		expect(makeMissing).toHaveBeenCalledWith('new.md', 'a');
		// Empty, it would open broken.
		expect(await follow('new.zip')).toEqual({ missing: true });
	});
});
