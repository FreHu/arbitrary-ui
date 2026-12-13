import { describe, expect, it } from 'vitest';
import type { Example } from '@arbitrary-ui/examples';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { DocumentState } from '@arbitrary-ui/viewer/document/document-state.svelte.ts';
import { ShownDoc } from './shown-doc.svelte.ts';

const orders = {
	id: 'orders',
	name: 'Orders',
	file: 'orders.json'
} as Example;
const folderExample = { id: 'shop', name: 'A shop' } as Example;

/** Starts a ShownDoc with nothing open on disk, over the examples above. */
function start(example?: Example) {
	const ws = { current: undefined } as unknown as Workspace;
	const parsed = new DocumentState();
	const shown = new ShownDoc(
		{ ws, examples: [orders, folderExample], parsed },
		{ exampleId: example?.id ?? '', besideExample: example }
	);
	return { shown, parsed, ws };
}

const file = (name: string) => ({ name }) as ReadFile;

describe('ShownDoc', () => {
	it('names an example by its file, a folder example by its id and format', () => {
		const { shown, parsed } = start(orders);
		expect(shown.shownName).toBe('orders.json');
		expect(shown.dataName).toBe('orders.json');
		expect(shown.docName).toBe('Orders');
		shown.exampleId = 'shop';
		parsed.readText({ text: 'a\tb\n1\t2\n' }, () => {});
		expect(shown.shownName).toBe('shop.tsv');
		expect(shown.dataName).toBeUndefined();
	});

	it('reads an example edited away as its file still, under no name in the header', () => {
		const { shown } = start(orders);
		shown.editedFrom = 'orders.json';
		shown.exampleId = '';
		expect(shown.dataName).toBe('orders.json');
		expect(shown.shownName).toBeUndefined();
	});

	it('names files opened together, or the folder they were played from', () => {
		const { shown } = start();
		shown.opened = [file('a.json'), file('b.json')];
		shown.openedName = 'a + b';
		expect(shown.shownName).toBe('a.json + b.json');
		expect(shown.docName).toBe('a + b');
		shown.openedFolder = 'songs';
		expect(shown.shownName).toBe('songs');
		shown.opened = [file('a.json')];
		expect(shown.dataName).toBe('a.json');
	});
});
