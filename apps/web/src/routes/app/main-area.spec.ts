// Every verb of the main area, on a wide window and on a phone, with a pane filling the window and
// without. What the browser keeps of it is in main-area.svelte.spec.ts, as effects don't run in Node.
import { describe, expect, it } from 'vitest';
import { MainArea } from './main-area.svelte';
import type { LinkedLayout, Pane } from './pane-layout';

/** Makes the main area showing `panes`; `is` says what the window and the document are. */
function areaOf(
	panes: [Pane, Pane],
	is: {
		wide?: boolean;
		documentOpen?: boolean;
		emptyFile?: boolean;
		madeFromFiles?: boolean;
	} = {},
	linked: LinkedLayout = {}
) {
	return new MainArea(
		{
			wide: () => is.wide ?? true,
			documentOpen: () => is.documentOpen ?? true,
			emptyFile: () => !!is.emptyFile,
			madeFromFiles: () => !!is.madeFromFiles
		},
		{ panes, stacked: false, ...linked }
	);
}

/** Lists the panes that show, the first one first. */
const shows = (area: MainArea) => area.shown.filter((p) => p !== 'none');

/** Fills the window with `pane`, as a click in it and the status bar's button do. */
function fillWith(area: MainArea, pane: Pane) {
	area.workedIn = area.arranged.indexOf(pane) as 0 | 1;
	area.fill();
	expect(shows(area)).toEqual([pane]);
}

/** Lists each verb and what shows after it, from Files beside the preview. */
const VERBS: {
	does: string;
	act: (area: MainArea) => void;
	/** Lists what a wide window shows. */
	wide: Pane[];
	layout?: 'stacked';
	/** Names the pane that goes on filling the window: what was asked for shows in it already. */
	keepsFilled?: Pane;
	/** Names the pane a phone shows. */
	phone: Pane;
}[] = [
	{
		does: 'shows the document',
		act: (a) => a.showDocument(),
		wide: ['files', 'preview'],
		keepsFilled: 'preview',
		phone: 'preview'
	},
	{
		does: 'shows Files',
		act: (a) => a.showFiles(),
		wide: ['files', 'preview'],
		keepsFilled: 'files',
		phone: 'files'
	},
	{
		does: 'shows the document in Files’ place',
		act: (a) => a.showDocumentInFilesPlace(),
		wide: ['preview'],
		keepsFilled: 'preview',
		phone: 'preview'
	},
	{
		does: 'opens a panel',
		act: (a) => a.toggle('editor'),
		wide: ['preview', 'editor'],
		layout: 'stacked',
		phone: 'editor'
	},
	{
		does: 'picks the page',
		act: (a) => a.pick('structure'),
		wide: ['files', 'structure'],
		phone: 'structure'
	},
	{
		does: 'jumps to a pane that shows',
		act: (a) => a.jumpTo('preview', 0),
		wide: ['files', 'preview'],
		keepsFilled: 'preview',
		phone: 'preview'
	},
	{
		does: 'jumps to a pane that doesn’t, the one jumped from staying',
		act: (a) => a.jumpTo('editor', 1),
		wide: ['editor', 'preview'],
		phone: 'editor'
	},
	{
		does: 'goes back to other panes',
		act: (a) => a.restore(['outline', 'editor']),
		wide: ['outline', 'editor'],
		// The page of the two: the text.
		phone: 'editor'
	},
	{
		does: 'closes the panel',
		act: (a) => a.closePanel(),
		wide: ['preview'],
		phone: 'preview'
	}
];

describe.each(VERBS)('$does', ({ act, wide, layout, keepsFilled, phone }) => {
	it('on a wide window', () => {
		const area = areaOf(['files', 'preview']);
		act(area);
		expect(shows(area)).toEqual(wide);
		expect(area.layout).toBe(layout ?? (wide.length === 1 ? 'one' : 'side'));
	});

	it.each(['files', 'preview'] as const)(
		'with %s filling the window',
		(filled) => {
			const area = areaOf(['files', 'preview']);
			fillWith(area, filled);
			act(area);
			const stays = keepsFilled === filled;
			expect(area.filled).toBe(stays);
			expect(shows(area)).toEqual(stays ? [filled] : wide);
		}
	);

	it.each([
		['the preview', ['none', 'preview'], phone],
		['Files', ['files', 'none'], phone],
		// A link or a wider window left two: the phone shows the page of them.
		['Files beside the preview', ['files', 'preview'], phone]
	] as [string, [Pane, Pane], Pane][])(
		'on a phone, from %s, filled or not',
		(_, panes, expected) => {
			for (const filled of [false, true]) {
				const area = areaOf(panes, { wide: false });
				if (filled) area.fill();
				act(area);
				expect(shows(area)).toEqual([expected]);
			}
		}
	);
});

describe('a panel’s key and its toggle', () => {
	it('closes the panel that shows, at any dock', () => {
		for (const linked of [{ stacked: true }, { stacked: false }]) {
			const area = areaOf(['preview', 'editor'], {}, linked);
			expect(area.panel).toBe('editor');
			area.toggle('editor');
			expect(shows(area)).toEqual(['preview']);
		}
	});

	it('brings back the panel behind the pane that fills the window, and closes the one that fills it', () => {
		const area = areaOf(['files', 'preview']);
		fillWith(area, 'preview');
		area.toggle('files');
		expect(shows(area)).toEqual(['files', 'preview']);
		fillWith(area, 'files');
		area.toggle('files');
		expect(shows(area)).toEqual(['preview']);
		expect(area.filled).toBe(false);
	});

	it('leaves the page as it is, and brings it back from behind a panel', () => {
		const area = areaOf(['files', 'editor']);
		area.toggle('editor');
		expect(shows(area)).toEqual(['files', 'editor']);
		fillWith(area, 'files');
		area.toggle('editor');
		expect(shows(area)).toEqual(['files', 'editor']);
	});

	it('on a phone takes the page’s place, and gives back what the page showed', () => {
		const area = areaOf(['none', 'preview'], { wide: false });
		area.pick('structure');
		area.toggle('outline');
		expect(area.panel).toBe('outline');
		area.toggle('files');
		expect(shows(area)).toEqual(['files']);
		area.toggle('files');
		expect(shows(area)).toEqual(['structure']);
		expect(area.panel).toBeUndefined();
	});

	it('on a phone with nothing open leaves Files, as there is nothing to give back', () => {
		const area = areaOf(['files', 'none'], {
			wide: false,
			documentOpen: false
		});
		area.toggle('files');
		expect(shows(area)).toEqual(['files']);
	});
});

describe('the dock', () => {
	it('goes below the page and back beside it, a filled window ended', () => {
		const area = areaOf(['files', 'preview']);
		fillWith(area, 'files');
		area.toggleDock();
		expect(shows(area)).toEqual(['preview', 'files']);
		expect(area.layout).toBe('stacked');
		area.toggleDock();
		expect(shows(area)).toEqual(['files', 'preview']);
		expect(area.layout).toBe('side');
	});

	it('follows the splitter’s keys round the window, the panel moving and never the page', () => {
		const area = areaOf(['preview', 'editor'], {}, { stacked: true });
		area.workedIn = 0;
		const seen = (['after', 'after', 'before', 'before'] as const).map(
			(side) => {
				expect(area.panes[area.docks]).toBe('editor');
				area.dock(side);
				return `${area.layout} ${area.panes.join()}`;
			}
		);
		expect(seen).toEqual([
			'side preview,editor',
			'stacked preview,editor',
			'side editor,preview',
			'stacked editor,preview'
		]);
	});

	it('puts the line where the panel keeps its size, on every side', () => {
		const area = areaOf(['preview', 'none']);
		area.toggle('files');
		expect(area.line).toBe(30);
		area.toggleDock();
		expect(area.line).toBe(70);
		area.line = 60;
		expect([area.rows, area.split]).toEqual([60, 30]);
	});
});

describe('what the document asks for', () => {
	it('an empty file shows its text, a document made from files only its preview', () => {
		const shown = (panes: [Pane, Pane], is: Parameters<typeof areaOf>[1]) =>
			shows(areaOf(panes, is));
		expect(shown(['files', 'preview'], { emptyFile: true })).toEqual([
			'files',
			'editor'
		]);
		expect(shown(['files', 'editor'], { madeFromFiles: true })).toEqual([
			'files',
			'preview'
		]);
		expect(shown(['editor', 'structure'], { madeFromFiles: true })).toEqual([
			'preview'
		]);
	});

	it('on a phone takes turns with Files, as any document does', () => {
		for (const is of [{ emptyFile: true }, { madeFromFiles: true }]) {
			const area = areaOf(['none', 'preview'], { wide: false, ...is });
			const document = shows(area);
			expect(document).toEqual([is.emptyFile ? 'editor' : 'preview']);
			area.showFiles();
			expect(shows(area)).toEqual(['files']);
			area.showDocument();
			expect(shows(area)).toEqual(document);
		}
	});
});
