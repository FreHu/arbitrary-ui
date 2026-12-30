import { describe, expect, it } from 'vitest';
import type { Opened } from '#web/workspace/workspace.svelte.ts';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import { HOME_TILES, homeOptions, homeRows, isHomeTile } from './home';

/** Builds an opened entry; the home page reads only its id, kind, name and whether it may be read. */
const opened = (
	id: string,
	kind: 'file' | 'folder',
	name: string,
	more: Partial<Opened> = {}
) =>
	({
		entry: {
			id,
			kind,
			name
		},
		access: 'granted',
		...more
	}) as unknown as Opened;

describe('the home page', () => {
	const entries = [
		opened('a', 'folder', 'docs'),
		opened('b', 'folder', 'docs'),
		opened('c', 'file', 'orders.csv'),
		opened('d', 'folder', 'music', { access: 'prompt' }),
		opened('e', 'folder', 'usb', { failed: 'gone', gone: true })
	];

	it('shows no tile’s id in its tooltip', () => {
		const { path } = homeOptions(entries);
		for (const row of homeRows(entries, true)) {
			const tile = formatValue(
				'path',
				row.path,
				row,
				{ namesAlone: true },
				path
			);
			expect(tile.text).toBe(path.values![row.path]);
			expect(tile.href).toBeTruthy();
			expect(tile.title).toBeUndefined();
		}
	});

	it('keys each tile by what it opens, two folders of one name two tiles; the app’s own last, apart', () => {
		const rows = homeRows(entries, true);
		expect(rows.map((r) => [r.path, r.type])).toEqual([
			['a', 'folder'],
			['b', 'folder'],
			['d', 'folder'],
			['e', 'folder'],
			['c', 'csv'],
			[HOME_TILES.openFolder, 'open-folder'],
			[HOME_TILES.openFiles, 'open-files'],
			[HOME_TILES.paste, 'paste'],
			[HOME_TILES.examples, 'examples'],
			[HOME_TILES.settings, 'settings'],
			[HOME_TILES.whatsNew, 'whats-new']
		]);
		expect(rows.map(isHomeTile)).toEqual([
			false,
			false,
			false,
			false,
			false,
			true,
			true,
			true,
			true,
			true,
			true
		]);
		expect(homeRows([], false).map((r) => r.path)).not.toContain(
			HOME_TILES.openFolder
		);
	});

	it("marks What's new while it holds changes the reader hasn't seen", () => {
		const whatsNew = (unseen: boolean) =>
			homeRows([], true, unseen).find((r) => r.path === HOME_TILES.whatsNew);
		expect(whatsNew(true)).toMatchObject({ state: 'new' });
		expect(whatsNew(false)).not.toHaveProperty('state');
	});

	it('names each tile as it is called, and marks one the page may not read yet with why', () => {
		const auiOptions = homeOptions(entries);
		expect(auiOptions.path?.values).toMatchObject({
			[HOME_TILES.examples]: 'Examples',
			a: 'docs',
			b: 'docs',
			c: 'orders.csv',
			d: 'music',
			e: 'usb'
		});
		const rows = homeRows(entries, true);
		expect(rows.find((r) => r.key === 'a')?.state).toBeUndefined();
		expect(rows.find((r) => r.key === 'd')?.state).toBe('reconnect');
		expect(rows.find((r) => r.key === 'e')?.state).toBe('gone');
		expect(auiOptions.$?.badge).toBe('state');
		expect(auiOptions.state?.icons).toMatchObject({
			gone: 'alert',
			reconnect: 'lock'
		});
		expect(auiOptions.state?.values?.gone).toMatch(/^Not there/);
	});
});
