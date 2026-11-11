// A data file on disk again, with the columns its hints add written in as real fields (see
// core's data-copy.ts): the same hints the export would use, nothing beside the copy.
import {
	copyWithAddedFields,
	type DataCopy
} from '@arbitrary-ui/core/infer/data-copy';
import { EACH, pathPattern } from '@arbitrary-ui/core/infer/hints';
import { readDocument, type ReadOptions } from './export-file';

export interface AddedFieldsFile {
	copy: DataCopy;
	/** Hint errors, and what the copy leaves out of the file. */
	warnings: string[];
}

export async function addFieldsFile(
	path: string,
	o: ReadOptions
): Promise<AddedFieldsFile> {
	const read = await readDocument(path, o);
	const copy = copyWithAddedFields(
		read.text,
		read.name,
		read.hints,
		read.schemaHints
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
	if (!copy.added.length)
		warnings.push(
			'No hint adds a column to a table: the copy holds the data as it is.'
		);
	return { copy, warnings };
}

/**
 * What the tables gained, a line per table, the tables in every row as one:
 * `$.orders: customer.name`, `$.orders[].lines: total_EUR`.
 */
export function addedLines(copy: DataCopy): string[] {
	const byTable = new Map<string, Set<string>>();
	for (const a of copy.added) {
		const key = pathPattern(
			a.path.map((p) => (typeof p === 'number' ? EACH : p))
		);
		const fields = byTable.get(key) ?? new Set();
		for (const f of a.fields) fields.add(f);
		byTable.set(key, fields);
	}
	return [...byTable].map(([t, f]) => `${t}: ${[...f].join(', ')}`);
}
