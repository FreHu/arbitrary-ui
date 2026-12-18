/**
 * Compares the vendored parser with PapaParse 5.7.2 as the product used it before vendoring
 * (oracle-5.7.2.js), on random CSV-like text, for every option set core reads with: rows, quoted
 * marks, errors and meta, parsed whole and stepped with an abort.
 *
 * Where the vendored parser differs on purpose, `intended` says so and leaves those inputs out.
 * Each entry there is a place a regression could hide: keep it as narrow as the change.
 */
import { expect, it } from 'vitest';
import Papa, { type ParseConfig, type QuotedRow } from './papaparse';
import oracle from './oracle-5.7.2.js';

/** Lists why an input may read differently, each a change made on purpose. */
const intended: [string, (input: string) => boolean][] = [
	[
		// A closing quote followed by whitespace up to the end of the text closes the field
		// (upstream PR #1178, ported). JavaScript's whitespace, U+FEFF included.
		'closing quote, then whitespace to the end',
		(input) => /"\s+$/.test(input)
	],
	[
		// A quote not doubled at a value's end, then the closing quote: `"43"";"next"` closes after `43"`.
		'two quotes, a delimiter or line break, a quote opening text',
		(input) => /""(?:[,;|\t]|\r?\n|\r)"[^"\s,;|\t]/.test(input)
	]
];

const CONFIGS: ParseConfig<QuotedRow>[] = [
	{},
	{ skipEmptyLines: 'greedy' },
	{ skipEmptyLines: true },
	{ skipEmptyLines: 'greedy', preview: 1 },
	{ skipEmptyLines: 'greedy', preview: 11 },
	{ quoteAfterSpaces: true, markQuoted: true },
	{ quoteAfterSpaces: true, markQuoted: true, delimiter: ',' },
	{ quoteAfterSpaces: true, markQuoted: true, delimiter: ';', newline: '\r\n' },
	{ quoteAfterSpaces: true, delimiter: ',', preview: 1 },
	{ delimiter: ',', newline: '\n', skipEmptyLines: 'greedy', markQuoted: true },
	// Where each field sits changes nothing read (the oracle has no fieldPositions: it ignores it).
	{ quoteAfterSpaces: true, markQuoted: true, fieldPositions: true }
];

/** Lists the characters the random text is made of: delimiters, quotes and line breaks weigh more. */
const ALPHABET = [
	'a',
	'b',
	'1',
	',',
	',',
	';',
	'\t',
	'|',
	'"',
	'"',
	' ',
	'\n',
	'\n',
	'\r\n',
	'\r',
	'﻿',
	'é'
];

interface Parsed {
	data: QuotedRow[];
	errors: { code: string; row?: number; index?: number }[];
	meta: { delimiter: string; cursor: number; truncated: boolean };
}
type Parse = (input: string, config: object) => Parsed | undefined;

/** Gives what is compared of a result: rows with their quoted marks, error codes and places, meta. */
const shape = (r: Parsed | undefined) =>
	r && {
		data: r.data.map((row) => ({ cells: [...row], quoted: row.quoted })),
		errors: r.errors.map(({ code, row, index }) => ({ code, row, index })),
		meta: {
			delimiter: r.meta.delimiter,
			cursor: r.meta.cursor,
			truncated: r.meta.truncated
		}
	};

/** Parses with a step that aborts at the `abortAt`th row; returns every row the step saw. */
function stepped(parse: Parse, input: string, config: object, abortAt: number) {
	const calls: unknown[] = [];
	parse(input, {
		...config,
		step: (r: Parsed & { data: QuotedRow }, p: { abort(): void }) => {
			calls.push({ ...shape({ ...r, data: [r.data] }) });
			if (calls.length === abortAt) p.abort();
		}
	});
	return calls;
}

it('reads 5,000 random texts as PapaParse 5.7.2 did, but where it differs on purpose', () => {
	let seed = 12345;
	const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
	const ours = Papa.parse as Parse;
	const theirs = (oracle as { parse: Parse }).parse;
	const differences: unknown[] = [];
	let compared = 0;
	for (let i = 0; i < 5000 && differences.length < 5; i++) {
		let input = '';
		for (let n = Math.floor(random() * 40); n > 0; n--)
			input += ALPHABET[Math.floor(random() * ALPHABET.length)];
		const abortAt = 1 + Math.floor(random() * 3);
		if (intended.some(([, applies]) => applies(input))) continue;
		compared++;
		for (const config of CONFIGS) {
			const whole = [ours, theirs].map((p) =>
				JSON.stringify(shape(p(input, { ...config })))
			);
			const steps = [ours, theirs].map((p) =>
				JSON.stringify(stepped(p, input, config, abortAt))
			);
			if (whole[0] !== whole[1] || steps[0] !== steps[1])
				differences.push({ input, config, ours: whole[0], theirs: whole[1] });
		}
	}
	expect(differences).toEqual([]);
	// Most inputs are compared, not left out as intended differences.
	expect(compared).toBeGreaterThan(4000);
});
