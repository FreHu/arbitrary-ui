/**
 * Hostile payloads: huge or broken JSON in strings, regex worst cases, huge objects, deep
 * nesting. Each case has a time budget; one blown means a tab that freezes on real data.
 * Budgets are generous (CI machines are slow); the point is catching quadratic work.
 */
import { describe, expect, it } from 'vitest';
import { parseBase64Json, parseJwt } from './formats/encoded';
import { readToken } from './formats/token';
import { detectShape, pivotShape, summarize } from './shape';
import { formatValue } from './values';
import { budgetsChecked, expectWithin } from '../timing-testing';

function ms(f: () => unknown, times = 1): number {
	const t0 = performance.now();
	for (let i = 0; i < times; i++) f();
	return (performance.now() - t0) / times;
}

const big = JSON.stringify({
	rows: Array.from({ length: 60_000 }, (_, i) => ({ id: i, name: `row ${i}` }))
});
const brokenEnd = `${big.slice(0, -40)},,,}`;
const unclosed = big.slice(0, -2);
const report: [string, number][] = [];
/** Runs `f` and reports its time; on CI, which checks no budget, once: it still has to get through it. */
const timed = (label: string, f: () => unknown, times = 3) => {
	expect(() => {
		report.push([label, ms(f, budgetsChecked ? times : 1)]);
	}, label).not.toThrow();
};

describe('hostile payloads', () => {
	it('gets through each, in its time', () => {
		timed('formatValue: valid JSON string', () => formatValue('payload', big));
		timed('formatValue: JSON string broken at the end', () =>
			formatValue('payload', brokenEnd)
		);
		timed('formatValue: unclosed JSON string', () =>
			formatValue('payload', unclosed)
		);
		timed('summarize: valid JSON string', () => summarize(big));
		timed('formatValue: 2M plain chars', () =>
			formatValue('note', 'a'.repeat(2_000_000))
		);
		timed('base64 check: 1M chars', () =>
			parseBase64Json('QUFB'.repeat(250_000))
		);
		timed('token check: 1M dots, a lead of spaces, line breaks', () => {
			for (const s of [
				`eyJ${'.'.repeat(1_000_000)}`,
				' '.repeat(1_000_000),
				`eyJ${'\n'.repeat(1_000_000)}`,
				`eyJ.${' \n'.repeat(500_000)}x`,
				`eyJ.${' '.repeat(1_000_000)}x`
			])
				readToken(s);
		});
		timed('jwt check: 1M dotted chars', () =>
			parseJwt(`${'a'.repeat(500_000)}.${'b'.repeat(500_000)}.`)
		);
		const n = 200_000;
		timed('email regex worst case', () =>
			formatValue('contact', `a@${'a.'.repeat(n)}!`)
		);
		timed('url regex worst case', () =>
			formatValue('link', `https://${'a'.repeat(n)} x`)
		);
		timed('iso date regex worst case', () =>
			formatValue('at', `2026-01-01T${'1'.repeat(n)}`)
		);
		timed('money string worst case', () =>
			formatValue('amount', `${'1'.repeat(n)}x`)
		);
		timed('code check: long run with no closing brace', () =>
			formatValue('css', `.a{${'b:c '.repeat(n)}`)
		);
		timed('code check: selectors without a body', () =>
			formatValue('css', `${'a,'.repeat(n)}{`)
		);
		const wide = Object.fromEntries(
			Array.from({ length: 100_000 }, (_, i) => [`k${i}`, i])
		);
		timed('detectShape: object with 100k keys', () => detectShape(wide), 1);
		timed(
			'pivotShape: two objects of 100k keys',
			() => pivotShape({ a: wide, b: wide }),
			1
		);
		timed('formatValue: 100k-char key', () =>
			formatValue('x'.repeat(100_000), 1)
		);
		const deep = JSON.parse(`${'{"a":'.repeat(3000)}1${'}'.repeat(3000)}`);
		timed(
			'pivotShape: nested 3000 deep',
			() => pivotShape({ x: deep, y: deep }),
			1
		);
		console.log(
			report.map(([l, t]) => `${t.toFixed(1).padStart(9)} ms  ${l}`).join('\n')
		);
		// Generous: a slow machine or the full suite running in parallel passes (the 100k-key pivot
		// took 250 ms alone, 520 ms under load); a quadratic regression on 100k keys takes seconds.
		for (const [label, t] of report) expectWithin(t, 1500, label);
	});
	it('a long base64 file that is not JSON is turned down without decoding it all', () => {
		const pdf = btoa(`%PDF-1.7 ${'x'.repeat(700_000)}`);
		expect(parseBase64Json(pdf)).toBeUndefined();
		expectWithin(
			ms(() => parseBase64Json(`${pdf.slice(1)}A`), 3),
			20
		);
	});
	it('a long string formatted again comes from the cache', () => {
		formatValue('payload', big);
		expect(ms(() => formatValue('payload', big), 5)).toBeLessThan(2);
	});
	it('JSON broken at the end shows as text, not an error', () => {
		expect(formatValue('payload', brokenEnd).kind).toBe('text');
		expect(formatValue('payload', unclosed).kind).toBe('text');
	});
});
