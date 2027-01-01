// Writes a data file back to disk with the columns its options add as real fields (see
// core's data-copy.ts), using the same options the export would, and nothing beside the copy.
import type { DropOptions } from '@arbitrary-ui/core/infer/drop-fields';
import {
	copyWithAddedFields,
	type DataCopy
} from '@arbitrary-ui/core/infer/data-copy';
import { everyRowPattern } from '@arbitrary-ui/viewer/render/view-edits';
import { EACH, type Path } from '@arbitrary-ui/core/infer/aui';
import { compileFormula } from '@arbitrary-ui/core/infer/formula/compile';
import { logItems } from '@arbitrary-ui/core/infer/formats/logs';
import type { DataInput } from './data-input';
import {
	failedText,
	mistakeText,
	noTableText,
	unknownText,
	zoneText
} from './eval-formula';
import { readDocument, type ReadOptions } from './export-file';
import { hasEmptyList } from './formula-flags';

export interface AddedFieldsFile {
	copy: DataCopy;
	/** Holds option errors, and what the copy leaves out of the file. */
	warnings: string[];
}

export async function addFieldsFile(
	input: DataInput,
	o: ReadOptions,
	drop?: DropOptions
): Promise<AddedFieldsFile> {
	const read = await readDocument(input, o);
	const copy = copyWithAddedFields(
		read.text,
		read.name,
		read.auiOptions,
		read.schemaOptions,
		drop
	);
	if (!copy)
		throw new Error(
			`${read.name}: no tables to add fields to in a file of this kind.`
		);
	const warnings = [...read.warnings, ...formulaWarnings(copy)];
	for (const flag of o.compute ?? []) {
		const name = flag.slice(0, flag.indexOf('=')).trim();
		const at = o.computeAt?.table;
		if (
			!copy.formulas.some((f) => f.name === name)
			&& !hasEmptyList(read.parsed.value, at)
		)
			throw new Error(
				noTableText('--compute', at, {
					value: logItems(read.name, read.parsed.value),
					auiOptions: read.auiOptions,
					schemaOptions: read.schemaOptions
				})
			);
	}
	if (copy.lost.includes('comments'))
		warnings.push(
			`${read.name}: its comments aren't in the copy${read.parsed.yaml ? ', nor its anchors and quoting' : ''}.`
		);
	if (copy.lost.includes('format'))
		warnings.push(
			`${read.name}: its format can't be written back, so the copy is ${copy.format === 'ndjson' ? 'JSON lines' : 'JSON'}.`
		);
	if (copy.unchecked)
		warnings.push(
			`${read.name}: its lists are empty, so the names given with --drop, --pick and --table weren't checked.`
		);
	else if (!copy.added.length && !copy.dropped.length && !o.compute?.length)
		warnings.push(
			drop?.hidden && !drop.drop && !drop.pick
				? 'No option hides a field the data has: the copy leaves nothing out.'
				: 'No option adds a column to a table: the copy holds the data as it is.'
		);
	return { copy, warnings };
}

/**
 * Warns of each formula that gives `null` for some items. Throws where one can't run, reads a field that
 * isn't there, or fails while a column it reads is left out: the copy would hold neither.
 */
function formulaWarnings(copy: DataCopy): string[] {
	return copy.formulas.flatMap((f) => {
		const at = everyRowPattern(f.path);
		if (f.error)
			throw new Error(
				mistakeText(`${f.name} at ${at}`, f.formula, f.error, f.name)
			);
		if (f.unknown)
			throw new Error(unknownText(f.name, 'column', f.unknown, at));
		const zone = f.zoned ? [zoneText(`${at}: ${f.name} takes days`)] : [];
		if (!f.fault) return zone;
		const said = failedText(f.name, at, f.failed, f.items, f.fault);
		const compiled = compileFormula(f.formula);
		const reads = 'error' in compiled ? [] : compiled.reads;
		// A column left out, or a field inside one (a list's hidden price).
		const gone = reads.filter((name) =>
			copy.dropped.some((d) =>
				d.path.length === f.path.length
					? isUnder(d.path, f.path) && d.fields.includes(name)
					: isUnder(d.path, [...f.path, EACH, name])
			)
		);
		if (gone.length)
			throw new Error(
				`${said}. The copy leaves out ${gone.join(', ')}, so those items would lose both. Keep ${gone.length > 1 ? 'them' : 'it'}, or write a formula that gives a value for every item.`
			);
		return [...zone, said];
	});
}

/** Tells whether a path is at another or inside it. */
const isUnder = (path: Path, at: Path) => at.every((p, i) => path[i] === p);

function groupByTable(
	entries: readonly {
		path: readonly (string | number)[];
		fields: readonly string[];
	}[]
): string[] {
	const byTable = new Map<string, Set<string>>();
	for (const entry of entries) {
		const key = everyRowPattern([...entry.path]);
		const fields = byTable.get(key) ?? new Set();
		for (const f of entry.fields) fields.add(f);
		byTable.set(key, fields);
	}
	return [...byTable].map(([t, f]) => `${t}: ${[...f].join(', ')}`);
}

/**
 * Lists what the tables gained, a line per table, the tables in every row as one:
 * `$.orders: customer.name`, `$.orders[].lines: took (ms)`, a formula's numbers with their unit.
 */
export const addedLines = (copy: DataCopy): string[] =>
	groupByTable(
		copy.added.map(({ path, fields, units }) => ({
			path,
			fields: fields.map((f) => (units.has(f) ? `${f} (${units.get(f)})` : f))
		}))
	);

/** Lists what the tables lost, a line per table, the tables in every row as one. */
export const droppedLines = (copy: DataCopy): string[] =>
	groupByTable(copy.dropped);
