import { describe, expect, it, vi } from 'vitest';
import type { Loaded, Workspace } from '#web/workspace/workspace.svelte.ts';
import { FileOnDisk } from './file-on-disk.svelte.ts';

/** Starts a FileOnDisk over a workspace whose open file reads `onDisk` next, the editor holding `text`. */
function fileOnDisk(
	text: { now: string },
	onDisk: () => Promise<Loaded | 'gone' | undefined>,
	beside: () => Promise<Loaded | undefined> = () => Promise.resolve(undefined)
) {
	const ws = {
		current: { id: 'a', path: 'a.json' },
		changedOnDisk: onDisk,
		besideChangedOnDisk: beside,
		refreshThemes: () => Promise.resolve()
	} as unknown as Workspace;
	const show = vi.fn<(d: Loaded) => void>();
	const showBeside = vi.fn<(d: Loaded) => void>();
	const file = new FileOnDisk(ws, {
		text: () => text.now,
		show,
		showBeside,
		saved: (t) => (text.now = t),
		wrote: () => Promise.resolve(),
		askUtf8: () => Promise.resolve(false),
		guessed: () => {}
	});
	return { file, show, showBeside };
}

/** Starts with `{"a":1}` read from disk and in the editor, `{"a":2}` on disk when read again. */
function changedOnDisk() {
	const text = { now: '{"a":1}' };
	const started = fileOnDisk(text, () => Promise.resolve({ text: '{"a":2}' }));
	started.file.read({ text: '{"a":1}' });
	return { ...started, text };
}

describe('the open file and its copy on disk', () => {
	it('shows what changed on disk while the editor holds no edits', async () => {
		const { file, show } = changedOnDisk();
		expect(file.dirty).toBe(false);
		await file.reloadIfChanged();
		expect(show).toHaveBeenCalledWith({ text: '{"a":2}' });
		expect(file.conflict).toBeUndefined();
	});

	it('with edits in the editor, leaves the choice to the reader; taking the disk’s shows it', async () => {
		const { file, show, text } = changedOnDisk();
		text.now = '{"a":"mine"}';
		expect(file.dirty).toBe(true);
		await file.reloadIfChanged();
		expect(show).not.toHaveBeenCalled();
		expect(file.conflict).toEqual({ text: '{"a":2}' });
		file.takeConflict();
		expect(show).toHaveBeenCalledWith({ text: '{"a":2}' });
		expect(file.conflict).toBeUndefined();
	});

	it('shows the files beside it at once while its own conflict waits, and taking the disk’s keeps them', async () => {
		const text = { now: '{"a":"mine"}' };
		let fresh: Loaded | undefined = { text: '{"a":2}', css: '.old {}' };
		const { file, show, showBeside } = fileOnDisk(
			text,
			() => Promise.resolve(fresh),
			() => Promise.resolve({ text: '{"a":2}', css: '.new {}' })
		);
		file.read({ text: '{"a":1}' });
		await file.reloadIfChanged();
		expect(showBeside).toHaveBeenLastCalledWith(fresh);
		fresh = undefined;
		await file.reloadIfChanged();
		expect(showBeside).toHaveBeenLastCalledWith(
			expect.objectContaining({ css: '.new {}' })
		);
		expect(show).not.toHaveBeenCalled();
		file.takeConflict();
		expect(show).toHaveBeenCalledWith({ text: '{"a":2}', css: '.new {}' });
	});

	it('says the file is gone, and why reading it failed until reading works again', async () => {
		let next: () => Promise<Loaded | 'gone' | undefined> = () =>
			Promise.resolve('gone');
		const { file } = fileOnDisk({ now: '' }, () => next());
		await file.reloadIfChanged();
		expect(file.gone).toBe(true);
		next = () => Promise.reject(new Error('locked'));
		await file.reloadIfChanged();
		expect(file.rereadFailed).toBe('locked');
		next = () => Promise.resolve(undefined);
		await file.reloadIfChanged();
		expect(file.rereadFailed).toBeUndefined();
		expect(file.gone).toBe(false);
	});

	it('forgets all of it when something else opens', async () => {
		const { file } = fileOnDisk({ now: 'edited' }, () =>
			Promise.resolve({ text: 'x' })
		);
		file.read({ text: 'before' });
		await file.reloadIfChanged();
		expect(file.conflict).toBeDefined();
		file.forget();
		expect([file.text, file.conflict, file.gone, file.dirty]).toEqual([
			undefined,
			undefined,
			false,
			false
		]);
	});
});
