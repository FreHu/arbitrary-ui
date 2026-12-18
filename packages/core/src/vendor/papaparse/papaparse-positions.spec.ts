/**
 * Holds `fieldPositions` to what the rows read: on random CSV-like text, each field's place in the
 * input must give back its cell, and the places must follow one another as the text is written.
 */
import { expect, it } from 'vitest';
import Papa, { type ParseConfig, type QuotedRow } from './papaparse';

const ALPHABET = [
	'a',
	'1',
	',',
	',',
	';',
	'"',
	'"',
	' ',
	'\n',
	'\n',
	'\r\n',
	'é'
];

/** Matches a quoted field as written: spaces, the quoted text, spaces and line-break characters after. */
const QUOTED = /^ *"([^]*)"\s*$/;

/** Lists what is wrong with a row's places, against the input it was read from. */
function problems(input: string, row: QuotedRow, delimiter: string): string[] {
	const out: string[] = [];
	const r = row.ranges ?? [];
	if (r.length !== row.length * 2)
		return [`${r.length / 2} places for ${row.length} cells`];
	for (let i = 0; i < row.length; i++) {
		const [start, end] = [r[2 * i], r[2 * i + 1]];
		if (start > end) out.push(`field ${i} ends before it starts`);
		if (i > 0 && input.slice(r[2 * i - 1], start) !== delimiter)
			out.push(`no delimiter alone between fields ${i - 1} and ${i}`);
		const written = input.slice(start, end);
		if (row.quoted?.includes(i)) {
			const m = QUOTED.exec(written);
			// A quoted field never closed (MissingQuotes) holds the rest of the text after its quote, as written.
			const unclosed = written.replace(/^ *"/, '');
			if (m?.[1].replaceAll('""', '"') !== row[i] && unclosed !== row[i])
				out.push(
					`quoted field ${i}: ${JSON.stringify(written)} for ${JSON.stringify(row[i])}`
				);
		} else if (
			written !== row[i]
			&& !(QUOTED.test(written) && i === row.length - 1)
		)
			out.push(
				`field ${i}: ${JSON.stringify(written)} for ${JSON.stringify(row[i])}`
			);
	}
	return out;
}

it.each<[string, ParseConfig<QuotedRow>]>([
	[
		'whole',
		{ delimiter: ',', newline: '\n', markQuoted: true, quoteAfterSpaces: true }
	],
	[
		'with blank rows skipped',
		{ delimiter: ',', skipEmptyLines: 'greedy', markQuoted: true }
	],
	[
		'by CRLF',
		{
			delimiter: ';',
			newline: '\r\n',
			markQuoted: true,
			quoteAfterSpaces: true
		}
	]
])(
	'places every field of 5,000 random texts where its cell is written, %s',
	(_, config) => {
		let seed = 777;
		const random = () =>
			(seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
		const found: unknown[] = [];
		for (let i = 0; i < 5000 && found.length < 5; i++) {
			let input = '';
			for (let n = Math.floor(random() * 30); n > 0; n--)
				input += ALPHABET[Math.floor(random() * ALPHABET.length)];
			const rows: QuotedRow[] = [];
			Papa.parse<QuotedRow>(input, {
				...config,
				fieldPositions: true,
				step: (r) => {
					rows.push(r.data);
				}
			});
			for (const row of rows) {
				const wrong = problems(input, row, config.delimiter!);
				if (wrong.length) found.push({ input, row: [...row], wrong });
			}
		}
		expect(found).toEqual([]);
	}
);

it('places fields after a byte order mark from after it, as meta.cursor counts', () => {
	const r = Papa.parse<QuotedRow>('﻿a,"b"\n', {
		delimiter: ',',
		fieldPositions: true
	});
	expect(r.data[0].ranges).toEqual([0, 1, 2, 5]);
});
