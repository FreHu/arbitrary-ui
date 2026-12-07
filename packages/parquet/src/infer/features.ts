// Reads what Hugging Face's `datasets` library writes about each column into a Parquet file's
// metadata: under the key `huggingface`, `{ info: { features: { <column>: { _type, … } } } }`.
import type { FileMetaData } from 'hyparquet';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';

/**
 * Finds each top-level column `datasets` describes as a ClassLabel, and its class names in order:
 * beans' `labels` 0, 1, 2 are `angular_leaf_spot`, `bean_rust`, `healthy`. Gives each its names by
 * the number stored, for the column's value labels; empty when the file says nothing of it.
 */
export function classNames(
	metadata: FileMetaData
): Map<string, Record<string, string>> {
	const out = new Map<string, Record<string, string>>();
	const text = metadata.key_value_metadata?.find(
		(kv) => kv.key === 'huggingface'
	)?.value;
	if (!text) return out;
	let features: unknown;
	try {
		features = (JSON.parse(text) as { info?: { features?: unknown } }).info
			?.features;
	} catch {
		// Metadata that isn't JSON describes nothing: the file still opens.
		return out;
	}
	if (!isPlainObject(features)) return out;
	for (const [column, feature] of Object.entries(features)) {
		if (!isPlainObject(feature) || feature._type !== 'ClassLabel') continue;
		const names = feature.names;
		if (!Array.isArray(names) || !names.every((n) => typeof n === 'string'))
			continue;
		out.set(
			column,
			Object.fromEntries(names.map((name, i) => [String(i), name]))
		);
	}
	return out;
}
