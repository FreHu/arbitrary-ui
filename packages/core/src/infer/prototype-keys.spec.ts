/**
 * Names every JavaScript object already has (`constructor`, `toString`, `valueOf`, `__proto__`), met in
 * data, options or a file's own words. A lookup that reads them from a plain object gets what the object
 * inherits, not what the data says: a column headed `function Object() { [native code] }`, a cell
 * showing it, a unit or a language that isn't one.
 */
import { describe, expect, it } from 'vitest';
import { calloutKind } from './markdown/callouts';
import { codeAs } from './values/code';
import { isDurationUnit } from './values/durations';
import { imageOf } from './formats/encoded';
import { syntaxLanguage } from './values/highlight';
import { humanizeKey } from './keys';
import { valueAt } from './guards';
import { detectShape } from './shape';
import { unitOf } from './values/units';
import { formatValue } from './values';

const INHERITED = ['constructor', 'toString', 'valueOf', 'hasOwnProperty'];

describe('names every object inherits', () => {
	it('a key named for one reads as its words', () => {
		expect(INHERITED.map((k) => humanizeKey(k))).toEqual([
			'Constructor',
			'To String',
			'Value of',
			'Has Own Property'
		]);
	});

	it('a row without such a field has nothing in that column', () => {
		const rows = [
			{ id: 1 },
			{
				id: 2,
				constructor: 'x',
				toString: 't',
				valueOf: 7,
				__proto__: 1
			}
		].map((r) =>
			JSON.parse(JSON.stringify(r).replace('"id":2', '"id":2,"__proto__":1'))
		);
		const shape = detectShape(rows);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		const first = shape.rows[0].cells;
		for (const k of [...INHERITED.slice(0, 3), '__proto__'])
			expect(first[k], k).toBeUndefined();
		expect(shape.rows[1].cells.constructor).toBe('x');
		// The file's own objects are left as they are.
		expect(Object.keys(rows[0])).toEqual(['id']);
	});

	it('a path through such a name finds nothing that isn’t there', () => {
		expect(valueAt({ a: 1 }, ['constructor'])).toBeUndefined();
		expect(valueAt({ a: { b: 1 } }, ['a', 'toString'])).toBeUndefined();
		expect(valueAt({ a: 1 }, ['__proto__'])).toBeUndefined();
		expect(valueAt([1], ['length'])).toBeUndefined();
		expect(valueAt([1, 2], [1])).toBe(2);
	});

	it('a key ending in such a word states no unit or duration', () => {
		expect(unitOf(['weight', 'constructor'])).toBeUndefined();
		expect(formatValue('run_constructor', 5)).toMatchObject({
			kind: 'number',
			text: '5'
		});
		expect(isDurationUnit('constructor' as never)).toBe(false);
	});

	it('a picture, code block or callout named by one is no known kind', () => {
		expect(imageOf('data:image/constructor;base64,AAAA')?.format).toBe(
			'CONSTRUCTOR'
		);
		expect(codeAs('x', 'constructor', {}).code?.caption).toMatch(
			/^CONSTRUCTOR /
		);
		expect(syntaxLanguage('constructor')).toBeUndefined();
		expect(calloutKind('constructor')).toEqual({ kind: 'note', known: false });
	});
});
