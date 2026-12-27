// Builds a workbook from cells, each number under its own format, and opens it as a host does, for specs.
import { readFile } from '@arbitrary-ui/core/input/decode';
import { readAsShown } from '@arbitrary-ui/core/infer/shown-table';
import { formatValue } from '@arbitrary-ui/core/infer/values';
import type { Row } from '@arbitrary-ui/core/infer/shape';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { columnLetter } from './document';
import { buildXlsx, numberCell, textCell, type SheetXml } from './xlsx-build';

/** Writes a cell: a text, or a number with its format's code; `#REF!` as an error. */
export type Cell = string | [number | string, string?] | null;

/** Builds a workbook of sheets given as cells, each number under its own format. */
export function book(
	sheets: Record<string, Cell[][]>,
	more: Record<string, Partial<SheetXml>> = {}
) {
	const codes = [
		...new Set(
			Object.values(sheets)
				.flat(2)
				.flatMap((c) => (Array.isArray(c) && c[1] ? [c[1]] : []))
		)
	];
	return buildXlsx(
		Object.entries(sheets).map(([name, rows]) => ({
			name,
			rows: rows
				.map((row, r) => {
					const cells = row.map((c, i) => {
						const ref = `${columnLetter(i)}${r + 1}`;
						if (c === null) return '';
						if (Array.isArray(c))
							return numberCell(
								ref,
								String(c[0]),
								c[1] ? codes.indexOf(c[1]) + 1 : 0
							);
						return c.startsWith('#')
							? `<c r="${ref}" t="e"><f>x</f><v>${c}</v></c>`
							: textCell(ref, c);
					});
					const hide = more[name]?.hiddenRows?.includes(r + 1);
					return `<row r="${r + 1}"${hide ? ' hidden="1"' : ''}>${cells.join('')}</row>`;
				})
				.join(''),
			...more[name]
		})),
		{
			formats: Object.fromEntries(codes.map((c, i) => [164 + i, c])),
			styles: [0, ...codes.map((_, i) => 164 + i)]
		}
	);
}

/** Opens a workbook as a host does, and gives how each cell shows. */
export async function shown(
	xlsx: Uint8Array<ArrayBuffer>,
	auiOptions: AuiOptions = {}
) {
	const read = await readFile(new File([xlsx], 'book.xlsx'));
	const { doc, optionsAt } = readAsShown(
		read.value,
		auiOptions,
		read.auiOptions
	);
	const sheets = doc as Record<string, Record<string, unknown>[]>;
	const o = { locale: 'en-US', timeZone: 'UTC' };
	const optionsOf = (sheet: string, c: string) => optionsAt([sheet, 0, c]);
	return {
		read,
		sheets,
		optionsOf,
		rows: (sheet: string): Row[] =>
			sheets[sheet].map((cells, key) => ({ key, cells })),
		texts: (sheet: string) =>
			sheets[sheet].map((r) =>
				Object.entries(r).map(
					([c, v]) => formatValue(c, v, r, o, optionsOf(sheet, c)).text
				)
			),
		cell: (sheet: string, row: number, c: string) =>
			formatValue(
				c,
				sheets[sheet][row][c],
				sheets[sheet][row],
				o,
				optionsOf(sheet, c)
			)
	};
}
