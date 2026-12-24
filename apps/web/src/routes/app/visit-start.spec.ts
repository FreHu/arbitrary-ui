import { describe, expect, it } from 'vitest';
import { exampleLink } from '@arbitrary-ui/core/examples';
import type { Example } from '@arbitrary-ui/examples';
import { readAddress } from './address';
import { visitStart, type Kept } from './visit-start';

const welcome = { id: 'welcome', name: 'Welcome' } as Example;
const orders = { id: 'orders', name: 'Orders' } as Example;
const EXAMPLES = [welcome, orders];
const NOTHING: Kept = { text: null, exampleId: null };

/** Starts a visit at `query`, the browser having kept `kept`. */
const at = (query: string, kept: Kept = NOTHING) =>
	visitStart(readAddress(query), query, kept, EXAMPLES);

describe('visitStart', () => {
	it('opens a bare visit on the home page, the last remembered file beside it', () => {
		const v = at('', { text: '{"a":1}', exampleId: orders.id });
		expect(v).toMatchObject({
			home: true,
			loadsExample: false,
			text: '{"a":1}',
			example: orders,
			reopensLast: true
		});
	});

	it('keeps a refresh on Home on Home: the tab showed it when it was left', () => {
		const kept = { ...NOTHING, tabShowed: 'home' as const };
		expect(at('', kept)).toMatchObject({ home: true, reopensLast: false });
	});

	it('says a refresh showed a document only where the address names nothing', () => {
		const kept = { ...NOTHING, tabShowed: 'document' as const };
		expect(at('', kept).showedDocument).toBe(true);
		expect(at('?folder=handbook', kept).showedDocument).toBe(false);
		expect(at('?settings', kept).showedDocument).toBe(false);
		expect(at('').showedDocument).toBe(false);
	});

	it('starts on the first example when nothing was kept', () => {
		expect(at('').example).toBe(welcome);
	});

	it('opens a linked example as if nothing were kept', () => {
		const v = at(`?example=${exampleLink(orders)}`, {
			text: 'mine',
			exampleId: welcome.id
		});
		expect(v).toMatchObject({
			home: false,
			loadsExample: true,
			text: null,
			example: orders,
			showsPlace: false,
			showsExampleFolder: true,
			reopensLast: false
		});
	});

	it('shows the folder a link names, not the linked example’s own', () => {
		const v = at('?example=orders&examples&dir=Tables');
		expect(v).toMatchObject({ showsPlace: true, showsExampleFolder: false });
	});

	it('waits for the folders before opening a linked file, and reopens the last file meanwhile', () => {
		const v = at('?folder=handbook&file=docs/setup.md');
		expect(v.linkedFile).toEqual({ folder: 'handbook', file: 'docs/setup.md' });
		expect(v).toMatchObject({ home: false, reopensLast: true });
	});

	it('shows a linked folder, without reopening the last file over it', () => {
		const v = at('?folder=handbook');
		expect(v).toMatchObject({
			home: false,
			showsPlace: true,
			reopensLast: false
		});
	});

	it('opens a dev file in its own panes: no home page, no example or last file under it', () => {
		const v = at('?devfile=../.scratch/claude/a.parquet', {
			text: 'mine',
			exampleId: orders.id
		});
		expect(v).toMatchObject({
			home: false,
			loadsExample: false,
			reopensLast: false,
			// The last visit's text, kept without its name, would read as plain text under a file that can't be read.
			text: null,
			example: undefined
		});
	});

	it('lets what the browser extension hands over win over the rest', () => {
		const v = at('?from=extension&folder=handbook&example=orders');
		expect(v).toMatchObject({
			handedOff: true,
			home: false,
			showsPlace: false,
			showsExampleFolder: false,
			reopensLast: false
		});
	});
});
