import { afterEach, describe, expect, it } from 'vitest';
import type { Example } from '@arbitrary-ui/examples';
import type { ReadFile } from '@arbitrary-ui/core/input/decode';
import type { Workspace } from '#web/workspace/workspace.svelte.ts';
import { ParsedText } from './parsed-text.svelte.ts';
import { FORGOTTEN, ShownDoc } from './shown-doc.svelte.ts';

let stop: (() => void) | undefined;
afterEach(() => stop?.());

const orders = {
	id: 'orders',
	name: 'Orders',
	file: 'orders.json'
} as Example;
const folderExample = { id: 'shop', name: 'A shop' } as Example;

/** Starts a ShownDoc with nothing open on disk, over the examples above. */
function start(example?: Example) {
	const ws = $state({ current: undefined }) as unknown as Workspace;
	const parsed = new ParsedText();
	let shown!: ShownDoc;
	stop = $effect.root(() => {
		shown = new ShownDoc(ws, [orders, folderExample], parsed, example);
	});
	return { shown, parsed, ws };
}

const file = (name: string) => ({ name }) as ReadFile;

describe('ShownDoc', () => {
	it('forgets every field that belongs to a document', () => {
		const { shown } = start(orders);
		const fresh = start();
		const filled: Record<string, unknown> = {
			opened: [file('a.json')],
			openedFolder: 'songs',
			openedName: 'a',
			aboutOpened: 'about',
			comparison: { files: [], text: '', auiText: '' },
			compared: [{ id: 'a' }, { id: 'b' }],
			rulesName: 'calls.aui.json',
			guessed: [file('a.json')],
			exampleId: 'orders',
			besideExample: orders,
			loadedText: '{}',
			linkedHeading: { fragment: 'setup' },
			skippedFiles: [{ name: 'b.json', error: 'x' }],
			comparedProblems: [{ name: 'orders.aui.json', error: 'x' }],
			fromBytes: { text: '', value: 1 },
			documentOptions: {}
		};
		expect(Object.keys(filled).sort()).toEqual([...FORGOTTEN].sort());
		Object.assign(shown, filled);
		shown.forget();
		for (const key of FORGOTTEN)
			expect(shown[key], key).toEqual(fresh.shown[key]);
	});

	it('names an example by its file, a folder example by its id and format', () => {
		const { shown, parsed } = start(orders);
		expect(shown.shownName).toBe('orders.json');
		expect(shown.dataName).toBe('orders.json');
		expect(shown.docName).toBe('Orders');
		shown.exampleId = 'shop';
		parsed.read('a\tb\n1\t2\n', undefined, undefined, () => {});
		expect(shown.shownName).toBe('shop.tsv');
		expect(shown.dataName).toBeUndefined();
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
