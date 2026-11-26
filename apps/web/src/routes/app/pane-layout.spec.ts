import { describe, expect, it } from 'vitest';
import {
	DEFAULT_ROWS,
	docked,
	documentInFilesPlace,
	initialLayout,
	withDocument,
	withEditorForEmpty,
	withFiles,
	withJumpTarget,
	withPane,
	type StoredLayout
} from './pane-layout';

describe('docked', () => {
	it('puts the moved pane at the side asked, and follows it there', () => {
		expect(docked(['preview', 'editor'], 1, 'before')).toEqual({
			panes: ['editor', 'preview'],
			workedIn: 0
		});
		expect(docked(['preview', 'editor'], 1, 'after')).toEqual({
			panes: ['preview', 'editor'],
			workedIn: 1
		});
		expect(docked(['preview', 'editor'], 0, 'after')).toEqual({
			panes: ['editor', 'preview'],
			workedIn: 1
		});
	});
});

describe('withJumpTarget', () => {
	it('keeps the pane jumped from, wherever it sits', () => {
		expect(withJumpTarget(['files', 'editor'], 'preview', 1, false)).toEqual([
			'preview',
			'editor'
		]);
		expect(withJumpTarget(['editor', 'files'], 'preview', 0, false)).toEqual([
			'editor',
			'preview'
		]);
	});
	it('changes nothing where the target shows already', () => {
		expect(
			withJumpTarget(['preview', 'structure'], 'structure', 0, false)
		).toEqual(['preview', 'structure']);
	});
	it('takes the empty pane before the other one', () => {
		expect(withJumpTarget(['editor', 'none'], 'preview', 0, false)).toEqual([
			'editor',
			'preview'
		]);
	});
	it("on a phone, takes the one pane's place", () => {
		expect(withJumpTarget(['none', 'editor'], 'preview', 1, true)).toEqual([
			'none',
			'preview'
		]);
	});
});

describe('withPane', () => {
	it('leaves the panes as they are when one shows it already', () => {
		expect(withPane(['preview', 'editor'], 'editor', 0)).toEqual([
			'preview',
			'editor'
		]);
	});
	it('fills the empty pane first', () => {
		expect(withPane(['none', 'preview'], 'editor', 1)).toEqual([
			'editor',
			'preview'
		]);
	});
	it('replaces the pane other than the one clicked in', () => {
		expect(withPane(['outline', 'preview'], 'editor', 1)).toEqual([
			'editor',
			'preview'
		]);
		expect(withPane(['outline', 'preview'], 'editor', 0)).toEqual([
			'outline',
			'editor'
		]);
	});
	it('else puts the editor first and anything else second', () => {
		expect(withPane(['outline', 'structure'], 'editor')).toEqual([
			'editor',
			'structure'
		]);
		expect(withPane(['outline', 'structure'], 'preview')).toEqual([
			'outline',
			'preview'
		]);
	});
});

describe('Files and the document', () => {
	it('on a phone take turns in its one pane', () => {
		expect(withFiles(['none', 'preview'], true, 1)).toEqual(['none', 'files']);
		expect(withDocument(['none', 'files'], true, 1)).toEqual([
			'none',
			'preview'
		]);
	});
	it('beside each other on a wide screen, Files first, as a file manager has it', () => {
		expect(withFiles(['preview', 'editor'], false, 0)).toEqual([
			'files',
			'preview'
		]);
		expect(withFiles(['preview', 'none'], false, 0)).toEqual([
			'files',
			'preview'
		]);
		expect(withDocument(['none', 'files'], false, 1)).toEqual([
			'files',
			'preview'
		]);
	});
	it('leave the panes where one shows them, Files beside the editor or the outline included', () => {
		expect(withFiles(['files', 'editor'], false, 1)).toEqual([
			'files',
			'editor'
		]);
		expect(withDocument(['outline', 'files'], false, 1)).toEqual([
			'outline',
			'files'
		]);
	});
	it('a file opened in Files’ place takes it, the other pane staying unless it was the preview', () => {
		expect(documentInFilesPlace(['files', 'preview'])).toEqual([
			'preview',
			'none'
		]);
		expect(documentInFilesPlace(['editor', 'files'])).toEqual([
			'editor',
			'preview'
		]);
	});
});

describe('an empty file', () => {
	it('shows in the editor, where the preview, the outline or the structure would show it', () => {
		expect(withEditorForEmpty(['none', 'preview'])).toEqual(['none', 'editor']);
		expect(withEditorForEmpty(['files', 'preview'])).toEqual([
			'files',
			'editor'
		]);
		expect(withEditorForEmpty(['outline', 'structure'])).toEqual([
			'editor',
			'structure'
		]);
	});
	it('leaves the panes as they are where the editor shows already', () => {
		expect(withEditorForEmpty(['preview', 'editor'])).toEqual([
			'preview',
			'editor'
		]);
	});
	it('beside Files alone, in the empty pane', () => {
		expect(withEditorForEmpty(['files', 'none'])).toEqual(['files', 'editor']);
	});
});

const NOTHING: StoredLayout = {
	panes: null,
	stacked: null,
	rows: null,
	layout: null
};

describe('initialLayout', () => {
	it('opens a first visit with the preview on top, most of the height, and the editor under it', () => {
		expect(initialLayout(NOTHING, true)).toEqual({
			panes: ['preview', 'editor'],
			stacked: true,
			rows: DEFAULT_ROWS,
			fromLink: false
		});
		expect(DEFAULT_ROWS).toBeGreaterThan(50);
	});

	it('opens a first visit on a phone with the preview alone', () => {
		expect(initialLayout(NOTHING, false).panes).toEqual(['none', 'preview']);
	});

	it('keeps the layout a reader chose', () => {
		expect(
			initialLayout(
				{
					...NOTHING,
					panes: 'editor,preview',
					stacked: 'false',
					rows: '40'
				},
				true
			)
		).toEqual({
			panes: ['editor', 'preview'],
			stacked: false,
			rows: 40,
			fromLink: false
		});
		expect(
			initialLayout({ ...NOTHING, panes: 'outline,preview' }, true).panes
		).toEqual(['outline', 'preview']);
	});

	it('shows what a link names over the reader’s choice, the rest as they left it', () => {
		const stored = {
			...NOTHING,
			panes: 'editor,preview',
			stacked: 'true'
		};
		expect(
			initialLayout(stored, true, { panes: ['outline', 'preview'] })
		).toMatchObject({
			panes: ['outline', 'preview'],
			stacked: true,
			fromLink: true
		});
		expect(initialLayout(stored, false, { stacked: false })).toMatchObject({
			panes: ['editor', 'preview'],
			stacked: false,
			fromLink: true
		});
		expect(
			initialLayout(stored, true, { panes: ['editor', 'preview'] }).fromLink
		).toBe(false);
	});

	it("keeps the old layout buttons' choice", () => {
		expect(initialLayout({ ...NOTHING, layout: 'side' }, true)).toMatchObject({
			panes: ['editor', 'preview'],
			stacked: false
		});
		expect(initialLayout({ ...NOTHING, layout: 'below' }, true)).toMatchObject({
			panes: ['editor', 'preview'],
			stacked: true
		});
	});

	it('falls back to the default on a stored value it cannot read', () => {
		expect(
			initialLayout(
				{
					...NOTHING,
					panes: 'none,none',
					rows: 'x'
				},
				true
			)
		).toMatchObject({ panes: ['preview', 'editor'], rows: DEFAULT_ROWS });
	});
});
