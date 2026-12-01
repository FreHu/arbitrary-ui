import { describe, expect, it, vi } from 'vitest';
import { browseKey, cursorMove, type CursorLayout } from './cursor-keys';

const ROWS: CursorLayout = { perLine: 1, sideways: false, pages: true };
const TILES: CursorLayout = { perLine: 4, sideways: true, pages: false };

describe('cursorMove', () => {
	it('steps a row with Up and Down, and jumps a page or to an end', () => {
		expect(cursorMove('ArrowDown', ROWS)).toEqual({ step: 1 });
		expect(cursorMove('ArrowUp', ROWS)).toEqual({ step: -1 });
		expect(cursorMove('PageDown', ROWS)).toEqual({ jump: 'PageDown' });
		expect(cursorMove('End', ROWS)).toEqual({ jump: 'End' });
		expect(cursorMove('ArrowLeft', ROWS)).toBeUndefined();
	});

	it('steps a tile with Left and Right, a line of them with Up and Down, and has no pages', () => {
		expect(cursorMove('ArrowRight', TILES)).toEqual({ step: 1 });
		expect(cursorMove('ArrowLeft', TILES)).toEqual({ step: -1 });
		expect(cursorMove('ArrowDown', TILES)).toEqual({ step: 4 });
		expect(cursorMove('ArrowUp', TILES)).toEqual({ step: -4 });
		expect(cursorMove('Home', TILES)).toEqual({ jump: 'Home' });
		expect(cursorMove('PageUp', TILES)).toBeUndefined();
	});

	it('moves nothing on any other key', () => {
		expect(cursorMove('Enter', ROWS)).toBeUndefined();
		expect(cursorMove(' ', TILES)).toBeUndefined();
	});
});

describe('browseKey', () => {
	const press = (key: string, mods: Partial<KeyboardEvent> = {}) => ({
		key,
		altKey: false,
		ctrlKey: false,
		metaKey: false,
		shiftKey: false,
		...mods
	});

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
