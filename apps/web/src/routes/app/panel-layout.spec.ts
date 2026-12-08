import { describe, expect, it } from 'vitest';
import {
	DEFAULT_PLACES,
	lineFor,
	panelShare,
	panelView,
	panesOf,
	readPlaces,
	togglePanel,
	withPage
} from './panel-layout';

describe('panelView', () => {
	it('reads the document as the page, the other pane as the panel, docked by its place', () => {
		expect(panelView(['files', 'preview'], false)).toEqual({
			page: 'preview',
			panel: 'files',
			dock: 'left'
		});
		expect(panelView(['preview', 'editor'], true)).toEqual({
			page: 'preview',
			panel: 'editor',
			dock: 'bottom'
		});
		expect(panelView(['preview', 'outline'], false)).toMatchObject({
			panel: 'outline',
			dock: 'right'
		});
	});

	it('puts the structure on the page over the document, which becomes its panel', () => {
		expect(panelView(['preview', 'structure'], false)).toEqual({
			page: 'structure',
			panel: 'preview',
			dock: 'left'
		});
	});

	it('reads Files as the page with nothing open, and an empty file’s text in the document’s place', () => {
		expect(panelView(['files', 'none'], false)).toMatchObject({
			page: 'files',
			panel: undefined
		});
		expect(panelView(['files', 'editor'], false)).toMatchObject({
			page: 'editor',
			panel: 'files',
			dock: 'left'
		});
	});
});

describe('panesOf', () => {
	it('writes back what panelView read, for every dock', () => {
		for (const [panes, stacked] of [
			[['files', 'preview'], false],
			[['preview', 'editor'], true],
			[['preview', 'outline'], false],
			[['structure', 'preview'], false],
			[['preview', 'none'], false]
		] as const)
			expect(panesOf(panelView([...panes], stacked))).toEqual({
				panes,
				stacked
			});
	});
});

describe('the rail and the page switch', () => {
	const files = panelView(['files', 'preview'], false);

	it('toggles a panel at its own dock, and closes it where it shows', () => {
		const text = togglePanel(files, 'editor', 'bottom');
		expect(panesOf(text)).toEqual({
			panes: ['preview', 'editor'],
			stacked: true
		});
		expect(togglePanel(text, 'editor', 'bottom').panel).toBeUndefined();
	});

	it('takes the document out of the panel as it takes the page', () => {
		const structure = panelView(['structure', 'preview'], false);
		expect(withPage(structure, 'preview')).toMatchObject({
			page: 'preview',
			panel: undefined
		});
		expect(withPage(files, 'structure')).toMatchObject({
			page: 'structure',
			panel: 'files'
		});
	});
});

describe('the panel’s size', () => {
	it('reads back from the line between what it put there, for every dock', () => {
		for (const dock of ['left', 'right', 'bottom'] as const) {
			const line = lineFor(dock, 30);
			const split = 'split' in line ? line.split : 50;
			const rows = 'rows' in line ? line.rows : 50;
			expect(panelShare(dock, split, rows)).toBe(30);
		}
	});
});

describe('readPlaces', () => {
	it('keeps what was kept, and the defaults for anything missing or wrong', () => {
		const places = readPlaces(
			'{"docks":{"files":"right","editor":"sideways"},"sizes":{"files":25,"editor":99}}'
		);
		expect(places.docks.files).toBe('right');
		expect(places.docks.editor).toBe(DEFAULT_PLACES.docks.editor);
		expect(places.sizes.files).toBe(25);
		expect(places.sizes.editor).toBe(DEFAULT_PLACES.sizes.editor);
		expect(readPlaces('not json')).toEqual(DEFAULT_PLACES);
	});
});
