import { describe, expect, it, vi } from 'vitest';
import { browseKey, cursorMove, type CursorLayout } from './cursor-keys';

/** Makes a key as pressed, with what `mods` holds down. */
const press = (key: string, mods: Partial<KeyboardEvent> = {}) => ({
	key,
	altKey: false,
	ctrlKey: false,
	metaKey: false,
	shiftKey: false,
	...mods
});

const ROWS: CursorLayout = { perLine: 1, sideways: false, pages: true };
const TILES: CursorLayout = { perLine: 4, sideways: true, pages: false };

describe('cursorMove', () => {
	it('steps a row with Up and Down, and jumps a page or to an end', () => {
		expect(cursorMove(press('ArrowDown'), ROWS)).toEqual({ step: 1 });
		expect(cursorMove(press('ArrowUp'), ROWS)).toEqual({ step: -1 });
		expect(cursorMove(press('PageDown'), ROWS)).toEqual({ jump: 'PageDown' });
		expect(cursorMove(press('End'), ROWS)).toEqual({ jump: 'End' });
		expect(cursorMove(press('ArrowLeft'), ROWS)).toBeUndefined();
	});

	it('steps a tile with Left and Right, a line of them with Up and Down, and has no pages', () => {
		expect(cursorMove(press('ArrowRight'), TILES)).toEqual({ step: 1 });
		expect(cursorMove(press('ArrowLeft'), TILES)).toEqual({ step: -1 });
		expect(cursorMove(press('ArrowDown'), TILES)).toEqual({ step: 4 });
		expect(cursorMove(press('ArrowUp'), TILES)).toEqual({ step: -4 });
		expect(cursorMove(press('Home'), TILES)).toEqual({ jump: 'Home' });
		expect(cursorMove(press('PageUp'), TILES)).toBeUndefined();
	});

	it('leaves a key with Alt, Ctrl or Cmd held to the browser, and takes it with Shift', () => {
		for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }])
			expect(cursorMove(press('ArrowLeft', held), TILES)).toBeUndefined();
		expect(cursorMove(press('ArrowLeft', { shiftKey: true }), TILES)).toEqual({
			step: -1
		});
	});

	it('moves nothing on any other key', () => {
		expect(cursorMove(press('Enter'), ROWS)).toBeUndefined();
		expect(cursorMove(press(' '), TILES)).toBeUndefined();
	});
});

describe('browseKey', () => {
	it('moves the cursor and says so', () => {
		const cursor = { step: vi.fn(), jump: vi.fn() };
		expect(browseKey(press('ArrowDown'), TILES, cursor)).toBe(true);
		expect(cursor.step).toHaveBeenCalledWith(4);
		expect(browseKey(press('End'), TILES, cursor)).toBe(true);
		expect(cursor.jump).toHaveBeenCalledWith('End');
	});

	it('leaves a key held with a modifier, and one that moves nothing, to others', () => {
		const cursor = { step: vi.fn(), jump: vi.fn() };
		expect(
			browseKey(press('ArrowDown', { shiftKey: true }), ROWS, cursor)
		).toBe(false);
		expect(browseKey(press('Enter'), ROWS, cursor)).toBe(false);
		expect(cursor.step).not.toHaveBeenCalled();
	});
});
