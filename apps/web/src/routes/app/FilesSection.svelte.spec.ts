import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi
} from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { flushSync, mount, unmount } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { deleteEntry, listEntries, putEntry } from '#web/workspace/store.ts';
import { Workspace } from '#web/workspace/workspace.svelte.ts';
import FilesSection from './FilesSection.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { install } from '@arbitrary-ui/core/plugins';
import { decks } from '#web/workspace/test-plugin.ts';

// A plugin's files a folder can open together.
install(decks);

async function file(dir: FileSystemDirectoryHandle, name: string) {
	const h = await dir.getFileHandle(name, { create: true });
	const w = await h.createWritable();
	await w.write('[]');
	await w.close();
}

/** The file and folder names the section shows, in order. */
const shown = () =>
	[...document.querySelectorAll('.au-files button span.name')].map((s) =>
		s.textContent?.trim()
	);

/** The folder `ws`, remembered and nothing else: orders.json, exports/customers.json, exports/2026/march.json. */
async function freshFolder() {
	localStorage.clear();
	for (const e of await listEntries()) await deleteEntry(e.id);
	const opfs = await navigator.storage.getDirectory();
	await opfs.removeEntry('ws', { recursive: true }).catch(() => {});
	const root = await opfs.getDirectoryHandle('ws', { create: true });
	await file(root, 'orders.json');
	const exports = await root.getDirectoryHandle('exports', { create: true });
	await file(exports, 'customers.json');
	const year = await exports.getDirectoryHandle('2026', { create: true });
	await file(year, 'march.json');
	await putEntry({
		id: 'f',
		kind: 'folder',
		name: 'ws',
		handle: root,
		openedAt: 1
	});
}

describe('the files section', () => {
	beforeEach(freshFolder);

	it('says it is opening the files before they are listed', async () => {
		const ws = new Workspace();
		await render(FilesSection, {
			onopenfiles: () => {},
			oncompare: () => {},
			ws,
			onopen: () => {},
			ontogether: () => {}
		});
		expect(document.querySelector('.au-loading')?.textContent).toContain(
			'Opening your files'
		);
		expect(document.body.textContent).not.toContain('Open a file or folder');
	});
	it("offers to open a folder's files of a plugin's type as one", async () => {
		const root = await (
			await navigator.storage.getDirectory()
		).getDirectoryHandle('ws');
		const album = await root.getDirectoryHandle('album', { create: true });
		await file(album, 'a.deck');
		await file(album, 'b.deck');
		const ws = new Workspace();
		await ws.init();
		const played: [string, string][] = [];
		await render(FilesSection, {
			onopenfiles: () => {},
			oncompare: () => {},
			ws,
			onopen: () => {},
			ontogether: (id, dir) => played.push([id, dir])
		});
		// It shows on hover over the folder.
		await page.getByRole('button', { name: 'album', exact: true }).hover();
		await page
			.getByRole('button', { name: 'Open the decks in “album”' })
			.click();
		expect(played).toEqual([['f', 'album']]);
		expect(
			document.querySelectorAll('button[data-tooltip="Open them as one list"]')
		).toHaveLength(1);
	});
	it('shows subfolders closed, opens and closes them and the folder, and finds files at any depth', async () => {
		const ws = new Workspace();
		await ws.init();
		await render(FilesSection, {
			onopenfiles: () => {},
			oncompare: () => {},
			ws,
			onopen: () => {},
			ontogether: () => {}
		});
		await expect.poll(shown).toEqual(['ws', 'exports', 'orders.json']);

		await page.getByRole('button', { name: 'exports' }).click();
		await expect
			.poll(shown)
			.toEqual(['ws', 'exports', '2026', 'customers.json', 'orders.json']);

		await page.getByRole('button', { name: 'ws' }).click();
		await expect.poll(shown).toEqual(['ws']);

		await userEvent.fill(page.getByRole('searchbox'), 'mar');
		await expect.poll(shown).toEqual(['ws', 'exports/2026/march.json']);
		await userEvent.fill(page.getByRole('searchbox'), 'nothing');
		await expect
			.element(page.getByText('No matching files'))
			.toBeInTheDocument();
	});
});

const root = async () =>
	(await navigator.storage.getDirectory()).getDirectoryHandle('ws');
/** Names right in a folder of the opened one, sorted. */
const names = async (path = '') => {
	let dir = await root();
	for (const p of path ? path.split('/') : [])
		dir = await dir.getDirectoryHandle(p);
	const out: string[] = [];
	for await (const n of dir.keys()) out.push(n);
	return out.sort();
};
/**
 * The section on the folder, once orders.json is listed. With `keep`, mounted past the test
 * (vitest-browser-svelte's render is gone after each), `keep` handed its unmount.
 */
async function show(
	onopen: (at: { path?: string }) => void = () => {},
	keep?: (unmount: () => void) => void
) {
	const ws = new Workspace();
	await ws.init();
	const props = {
		ws,
		onopenfiles: () => {},
		oncompare: () => {},
		onopen,
		ontogether: () => {}
	};
	if (keep) {
		const target = document.body.appendChild(document.createElement('div'));
		const section = mount(FilesSection, { props, target });
		flushSync();
		keep(() => {
			unmount(section);
			target.remove();
		});
	} else await render(FilesSection, props);
	// vi.waitFor, not expect.poll: this runs in a beforeAll too.
	await vi.waitFor(() => expect(shown()).toContain('orders.json'));
	return ws;
}
const menuOn = async (name: string, action: string) => {
	await page
		.getByRole('button', { name, exact: true })
		.click({ button: 'right' });
	await page.getByRole('menuitem', { name: action }).click();
};

describe('renaming orders.json with its hints and labels', () => {
	let ws: Workspace;
	let done = () => {};
	beforeAll(async () => {
		// The last test's render is still there until the next test begins.
		cleanup();
		await freshFolder();
		await file(await root(), 'orders.hints.json');
		await file(await root(), 'orders.cs.labels.json');
		ws = await show(undefined, (unmount) => (done = unmount));
		await ws.load({ id: 'f', path: 'orders.json' });
	});
	afterAll(() => done());

	it('refuses a name already there or one a disk can’t hold, and Esc leaves the name as it was', async () => {
		await menuOn('orders.json', 'Rename…');
		await userEvent.keyboard('{Control>}a{/Control}exports{Enter}');
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('“exports” is already here: pick another name');
		await userEvent.keyboard('{Control>}a{/Control}a/b{Enter}');
		await expect
			.poll(() => page.getByRole('alert').element().textContent)
			.toContain('Pick a name without');
		await userEvent.keyboard('{Escape}');
		expect(await names()).toEqual([
			'exports',
			'orders.cs.labels.json',
			'orders.hints.json',
			'orders.json'
		]);
	});

	// After the test above, which leaves every name as it was.
	it('renames a file, its hints and labels with it, and keeps the open one open', async () => {
		await menuOn('orders.json', 'Rename…');
		const field = page.getByRole('textbox', {
			name: 'New name for “orders.json”'
		});
		// The name without its extension is selected, ready to type over.
		await userEvent.keyboard('sales{Enter}');
		await expect.element(field).not.toBeInTheDocument();
		expect(await names()).toEqual([
			'exports',
			'sales.cs.labels.json',
			'sales.hints.json',
			'sales.json'
		]);
		expect(ws.current).toEqual({ id: 'f', path: 'sales.json' });
		await expect.poll(shown).toContain('sales.json');
	});
});

describe('the files menu', () => {
	beforeEach(freshFolder);

	it('duplicates a file beside it with its hints, and F2 renames from the keyboard', async () => {
		await file(await root(), 'orders.hints.json');
		await show();
		await menuOn('orders.json', 'Duplicate');
		await expect.poll(shown).toContain('orders copy.json');
		expect(await names()).toEqual([
			'exports',
			'orders copy.hints.json',
			'orders copy.json',
			'orders.hints.json',
			'orders.json'
		]);
		page
			.getByRole('button', { name: 'orders copy.json', exact: true })
			.element()
			.focus();
		await userEvent.keyboard('{F2}');
		await expect
			.element(
				page.getByRole('textbox', { name: 'New name for “orders copy.json”' })
			)
			.toBeInTheDocument();
	});

	it('deletes a file and its hints once confirmed, and a folder with all in it', async () => {
		await file(await root(), 'orders.hints.json');
		await show();
		const asked: string[] = [];
		let answer = false;
		window.confirm = (q) => (asked.push(q ?? ''), answer);
		await menuOn('orders.json', 'Delete…');
		expect(asked.at(-1)).toBe(
			"Delete “orders.json” with orders.hints.json? They're deleted from disk, not moved to the recycle bin."
		);
		expect(await names()).toContain('orders.json');
		answer = true;
		await menuOn('orders.json', 'Delete…');
		await expect.poll(() => names()).toEqual(['exports']);

		await page
			.getByRole('button', { name: 'exports', exact: true })
			.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Delete…' }).click();
		expect(asked.at(-1)).toMatch(
			/^Delete the folder “exports” and everything in it\?/
		);
		await expect.poll(() => names()).toEqual([]);
	});

	it('makes a folder, shows it while empty, and a file in it that then opens', async () => {
		const opened: (string | undefined)[] = [];
		await show((at) => opened.push(at.path));
		await menuOn('ws', 'New folder…');
		await userEvent.keyboard('reports{Enter}');
		await expect.poll(shown).toContain('reports');
		await menuOn('reports', 'New file…');
		await expect
			.element(page.getByRole('textbox', { name: 'Name of the new file' }))
			.toBeInTheDocument();
		await userEvent.keyboard('q1.json{Enter}');
		await expect.poll(() => names('reports')).toEqual(['q1.json']);
		await expect.poll(() => opened).toEqual(['reports/q1.json']);
	});

	it('renames a folder with what is in it', async () => {
		await show();
		await menuOn('exports', 'Rename…');
		await userEvent.keyboard('{Control>}a{/Control}archive{Enter}');
		await expect.poll(() => names()).toEqual(['archive', 'orders.json']);
		expect(await names('archive')).toEqual(['2026', 'customers.json']);
	});
});
