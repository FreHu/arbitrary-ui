// Writes a data file back to disk with the columns its options add as real fields (see
// core's data-copy.ts), using the same options the export would, and nothing beside the copy.
import type { DropOptions } from '@arbitrary-ui/core/infer/drop-fields';
import {
	copyWithAddedFields,
	type DataCopy
} from '@arbitrary-ui/core/infer/data-copy';
import { everyRowPattern } from '@arbitrary-ui/viewer/render/view-edits';
import { readDocument, type ReadOptions } from './export-file';

export interface AddedFieldsFile {
	copy: DataCopy;
	/** Holds option errors, and what the copy leaves out of the file. */
	warnings: string[];
}

export async function addFieldsFile(
	path: string,
	o: ReadOptions,
	drop?: DropOptions
): Promise<AddedFieldsFile> {
	const read = await readDocument(path, o);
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
	const warnings = [...read.warnings];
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
	else if (!copy.added.length && !copy.dropped.length)
		warnings.push(
			drop?.hidden && !drop.drop && !drop.pick
				? 'No option hides a field the data has: the copy leaves nothing out.'
				: 'No option adds a column to a table: the copy holds the data as it is.'
		);
	return { copy, warnings };
}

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
 * `$.orders: customer.name`, `$.orders[].lines: total_EUR`.
 */
export const addedLines = (copy: DataCopy): string[] =>
	groupByTable(copy.added);

/** Lists what the tables lost, a line per table, the tables in every row as one. */
export const droppedLines = (copy: DataCopy): string[] =>
	groupByTable(copy.dropped);
