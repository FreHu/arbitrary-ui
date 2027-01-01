// Both halves of a link followed: the Host's, over files on disk, and the page's, over a stand-in for the Sidebar.
import '@arbitrary-ui/shipped/install-core';
import { afterEach, expect, it } from 'vitest';
import { resolveLink, resolveLinks, type LinkRequest } from './host-files';
import { backend, removeTempDirs, tempDir, writeUnder } from './host-testing';
import { openLink } from './links';
import type { DshContext } from './types';

afterEach(removeTempDirs);

it('opens what the viewer shows, and says of anything else why it stays shut', async () => {
	const root = tempDir();
	for (const name of ['notes.md', 'orders.csv', 'backup.zip', 'song.mp3'])
		writeUnder(root, `docs/${name}`, 'a');
	const api = backend(root);
	const opened: unknown[] = [];
	const services: Record<string, unknown> = {
		connection: {
			rpc: {
				call: async (
					_channel: string,
					_method: string,
					asked: LinkRequest
				) => ({
					ok: true,
					value: await resolveLink(api, asked)
				})
			}
		},
		sidebarRight: {
			openResource: (address: string, options: unknown) =>
				opened.push([address, options]),
			openTab: (_kind: string, options: unknown) => opened.push(options)
		}
	};
	const ctx = { get: (name: string) => services[name] } as DshContext;
	const follow = (href: string) =>
		openLink(ctx, { sessionId: 'session-1', path: 'docs/notes.md' }, href);

	expect(await follow('backup.zip')).toEqual({ notShown: true });
	expect(await follow('gone.md')).toEqual({ missing: true });
	expect(await follow('../../out.md')).toEqual({ outside: true });
	expect(opened).toEqual([]);
	expect(await follow('song.mp3')).toEqual({ opened: true });
	expect(await follow('Orders.csv#top')).toEqual({ opened: true });
	expect(opened).toEqual([
		[expect.stringContaining('docs/song.mp3'), expect.anything()],
		[
			expect.stringContaining('docs/orders.csv'),
			expect.objectContaining({ params: { heading: 'top' } })
		]
	]);
	expect(await follow('../docs')).toEqual({ folder: true, revealed: true });
	expect(opened.at(-1)).toEqual({ params: { path: 'docs' } });
});

it('says what links lead to without opening anything, for the structure to list', async () => {
	const root = tempDir();
	for (const path of ['docs/notes.md', 'docs/orders.csv', 'data/a.csv'])
		writeUnder(root, path, 'a');
	expect(
		await resolveLinks(backend(root), {
			sessionId: 'session-1',
			path: 'docs/notes.md',
			hrefs: ['notes.md', '/data/a.csv', '../data', 'gone.md', '../../out.md']
		})
	).toEqual([
		{ kind: 'file', path: 'docs/notes.md' },
		{ kind: 'file', path: 'data/a.csv' },
		{ kind: 'folder', path: 'data' },
		{ kind: 'missing', path: 'docs/gone.md' },
		{ kind: 'outside' }
	]);
});
