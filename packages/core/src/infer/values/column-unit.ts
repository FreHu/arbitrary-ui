// Says what unit a column's numbers count in, where its options or its name state one for the whole
// column: what a formula refuses or converts by, and what the command line names beside a value.
import { statedUnitId } from './measures';
import type { FieldOptions } from '../aui';
import { wordsOf } from '../keys';
import { namesBasisPoints, namesBytes, statedBitrate } from './bytes-and-rates';
import { SPAN_ANY, statedTimeUnit } from './durations';
import { unitOf } from './units';

export interface ColumnUnit {
	/** Names the unit: one of unit-table.ts, else as Intl does (`kilogram`) or as shown (`gal`). */
	unit: string;
	/** Says only the column's name states it, which an option would overrule. */
	named?: true;
}

/**
 * Finds the unit a column states: its `sourceUnit`, else what its name says (`durationMs`, `weightKg`)
 * where the options don't have it read as something else. Undefined where nothing states one: a
 * percentage whose scale is a guess, a `size`.
 */
export function columnUnit(
	name: string,
	options: FieldOptions | undefined
): ColumnUnit | undefined {
	if (options?.sourceUnit) return { unit: statedUnitId(options.sourceUnit) };
	const format = options?.format;
	if (format === 'bytes') return { unit: 'bytes' };
	if (options?.currency || (format !== undefined && format !== 'duration'))
		return undefined;
	const unit = namedUnit(wordsOf(name, options), format === 'duration');
	return unit === undefined ? undefined : { unit, named: true };
}

function namedUnit(
	words: readonly string[],
	timeOnly: boolean
): string | undefined {
	const time = statedTimeUnit(words);
	if (time || timeOnly) return time;
	const rate = statedBitrate(words);
	if (rate) return rate;
	if (namesBytes(words)) return 'bytes';
	if (namesBasisPoints(words)) return 'bp';
	if (words.some((w) => SPAN_ANY.has(w))) return undefined;
	const unit = unitOf(words);
	return unit && ('intl' in unit ? unit.intl : unit.label);
}
