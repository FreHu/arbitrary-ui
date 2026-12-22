import { describe, expect, it } from 'vitest';
import { TypedNumber } from './typed-number';

/**
 * Presses `keys` on a table, `gap` ms apart, where a digit that isn't a number's opens a menu. Lists what
 * each did: `menu 1` opened one, `-` is the number's, a key's own name goes on to the table or the menu.
 */
function press(keys: string[], gap = 100) {
	let menu: string | undefined;
	const n = new TypedNumber({
		shown: () => menu !== undefined,
		close: () => (menu = undefined)
	});
	const did = keys.map((key, i) => {
		const e = { key, timeStamp: i * gap } as KeyboardEvent;
		if (n.key(e, menu === undefined)) return '-';
		if (menu === undefined && /^[1-9]$/.test(key)) {
			menu = key;
			return `menu ${key}`;
		}
		if (key === 'Escape') menu = undefined;
		return key;
	});
	return { did, menu };
}

describe('a number typed over a table', () => {
	it('runs no command: the menu its first digit opened closes, and Enter is the number’s', () => {
		expect(press(['1', '6', '.', '5', '0', 'Enter'])).toEqual({
			did: ['menu 1', '-', '-', '-', '-', '-'],
			menu: undefined
		});
		expect(press(['0', '.', '5', 'Enter'])).toEqual({
			did: ['0', '-', '-', '-'],
			menu: undefined
		});
		expect(press(['-', '5', 'Enter'])).toEqual({
			did: ['-', '-', '-'],
			menu: undefined
		});
	});

	it('closes the menu on a second digit however late', () => {
		expect(press(['1', '6'], 5000)).toEqual({
			did: ['menu 1', '-'],
			menu: undefined
		});
	});

	it('leaves a digit alone its menu, and the next one after another key or a pause', () => {
		expect(press(['3', 'ArrowDown', 'Enter']).did).toEqual([
			'menu 3',
			'ArrowDown',
			'Enter'
		]);
		expect(press(['1', 'Escape', '2']).did).toEqual([
			'menu 1',
			'Escape',
			'menu 2'
		]);
		expect(press(['0', '2'], 2000).did).toEqual(['0', 'menu 2']);
	});
});
