import { expect, test } from 'vitest';
import { exampleText, hasExample } from '../testing';
import { markHidden } from './hidden-chars';

// What looking for hidden characters costs, per string and over every string of the huge example:
// clean ASCII, clean Czech, Cyrillic (which takes the slow path's word scan), long text, and text with
// a mark in it. Predicted: tens of nanoseconds a short clean string, a few ms over the huge example.
//   npx vitest run --project core packages/core/src/infer/hidden-chars.bench.ts

const u = (...codes: number[]) => String.fromCodePoint(...codes);

const SAMPLES: Record<string, string> = {
	'ascii, 12 chars': 'Customer 997',
	'czech, 24 chars': 'Žluťoučký kůň úpěl ódy',
	'cyrillic, 30 chars': 'Москва, улица Тверская, дом 7',
	'mixed scripts, 30 chars': `Moskva ${u(0x0430)}nd Москва, Tverskaya`,
	'ascii, 2000 chars': 'Lorem ipsum dolor sit amet. '.repeat(72).slice(0, 2000),
	'with an RLO, 16 chars': `invoice_${u(0x202e)}fdp.exe`
};

function median(run: () => void, rounds = 7): number {
	const times: number[] = [];
	for (let r = 0; r < rounds; r++) {
		const start = performance.now();
		run();
		times.push(performance.now() - start);
	}
	times.sort((a, b) => a - b);
	return times[rounds >> 1];
}

test('markHidden per string', () => {
	const N = 200_000;
	for (const [name, text] of Object.entries(SAMPLES)) {
		let found = 0;
		const ms = median(() => {
			for (let i = 0; i < N; i++) if (markHidden(text)) found++;
		});
		expect(found).toBeGreaterThanOrEqual(0);
		console.log(
			`${name.padEnd(26)} ${((ms * 1e6) / N).toFixed(0).padStart(6)} ns`
		);
	}
});

test.skipIf(!hasExample('01-tables/07-huge-table.json'))(
	'markHidden over every string of the huge example',
	async () => {
		const strings: string[] = [];
		const walk = (v: unknown) => {
			if (typeof v === 'string') strings.push(v);
			else if (Array.isArray(v)) v.forEach(walk);
			else if (v && typeof v === 'object')
				for (const [k, x] of Object.entries(v)) {
					strings.push(k);
					walk(x);
				}
		};
		walk(JSON.parse(await exampleText('01-tables/07-huge-table.json')));
		let found = 0;
		const ms = median(() => {
			found = 0;
			for (const s of strings) if (markHidden(s)) found++;
		});
		expect(strings.length).toBeGreaterThan(0);
		console.log(
			`huge example:${strings.length} strings and keys, ${found} with marks, median ${ms.toFixed(1)} ms`
		);
	}
);
