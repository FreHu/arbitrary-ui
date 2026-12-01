// What a schema laid over the Diagram's structure says: the forms of a `oneOf` the data takes, a
// note on a row, the required field some objects lack. Reads the schema's places, draws nothing.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { Field } from '@arbitrary-ui/core/infer/structure';
import {
	allowedRange,
	allowedValues,
	declaredFields,
	namesFields,
	requiredFields,
	takesOthers,
	type SchemaPlace
} from '@arbitrary-ui/core/infer/schema/schema-walk';
import type { RenderSettings } from '../context';
import { rangeTexts, type Counter } from './diagram-text';
import type { SchemaVariants } from '../schema-index';
import {
	matchAt,
	rowPattern,
	shapeOfMatch,
	type Box,
	type MergedShape,
	type Row
} from './structure-layout';
import { branchNames } from '../variants';

/** Finds what the schema says at a pattern in the data. */
export type SchemaPlaceAt = (pattern: Path) => SchemaPlace | undefined;

/** Holds the forms a shape's `oneOf` offers (named, with their fields) and which of them the data takes. */
export interface Forms {
	names: string[];
	fields: string[][];
	used: Set<number>;
}

/** Lists, for each shape drawn under a `oneOf`, the forms the schema offers there and those the data takes. */
export function formsByShape(
	structure: Field,
	variants: SchemaVariants | undefined,
	s: RenderSettings
): Map<MergedShape, Forms> {
	const byShape = new Map<MergedShape, Forms>();
	for (const [key, v] of variants ?? []) {
		const path = JSON.parse(key) as Path;
		const m = matchAt(structure, path);
		const shape = m && shapeOfMatch(m);
		if (!shape) continue;
		const k = byShape.get(shape) ?? {
			names: branchNames(s, path, v.branches),
			fields: v.branches.map((b) => b.fields),
			used: new Set<number>()
		};
		for (const i of v.matched) k.used.add(i);
		byShape.set(shape, k);
	}
	return byShape;
}

/** Lists the forms of a shape's `oneOf` no value takes, each drawn beside it, faded. */
export function unusedForms(
	forms: Map<MergedShape, Forms>,
	shape: MergedShape
) {
	const k = forms.get(shape);
	if (!k) return [];
	return k.names.flatMap((name, i) =>
		k.used.has(i) ? [] : [{ name, fields: k.fields[i] }]
	);
}

/** Says how many of its forms a box's values take, and names the rest. */
export function formsNote(k: Forms | undefined, n: Counter) {
	if (!k) return undefined;
	const used = k.names.filter((_, i) => k.used.has(i));
	const rest = k.names.filter((_, i) => !k.used.has(i));
	return {
		text: t('structure.kinds', {
			count: k.names.length,
			n: n(k.names.length),
			used: n(used.length)
		}),
		tip: rest.length
			? t('structure.kindsTitle', {
					used: used.join(', '),
					unused: rest.join(', ')
				})
			: t('structure.kindsAllTitle', { used: used.join(', ') })
	};
}

/** Says what the schema says of a row that the data alone doesn't: not named by it, or how much of what it allows the data uses. */
export function schemaNote(
	schemaPlace: SchemaPlaceAt | undefined,
	boxes: Box[],
	box: Box,
	row: Row,
	n: Counter,
	/** Writes the data's numbers in this language, as the boxes do. */
	locale?: string
): { text: string; tip: string; warn?: boolean } | undefined {
	if (!schemaPlace || row.absent || !row.key) return undefined;
	const own = schemaPlace(rowPattern(boxes, box));
	if (
		own
		&& namesFields(own)
		&& !takesOthers(own)
		&& !declaredFields(own).includes(row.key)
	)
		return {
			text: t('structure.unnamed'),
			tip: t('structure.unnamedTitle'),
			warn: true
		};
	const at = schemaPlace(rowPattern(boxes, box, row.key));
	if (!at) return undefined;
	const v = row.field.values;
	const allowed = allowedValues(at);
	if (allowed && v.top) {
		const names = allowed.map(String);
		const unused = names.filter((a) => !v.top!.has(a));
		return {
			text: t('structure.allowedUsed', {
				count: names.length,
				n: n(names.length),
				used: n(names.length - unused.length)
			}),
			tip: unused.length
				? t('structure.allowedTitle', {
						allowed: names.join(', '),
						unused: unused.join(', ')
					})
				: t('structure.allowedAllTitle', { allowed: names.join(', ') })
		};
	}
	const range = allowedRange(at);
	if (range && v.number) {
		const end = (x: number | undefined) => (x === undefined ? '…' : n(x));
		const [from, to] = rangeTexts(v, locale);
		return {
			text: t('structure.allowedRange', {
				min: end(range.min),
				max: end(range.max)
			}),
			tip: t('structure.rangeTitle', {
				min: end(range.min),
				max: end(range.max),
				from,
				to
			})
		};
	}
	return undefined;
}

/** Says that the schema requires a row's field, and how many objects lack it; undefined where none do. */
export function requiredGap(
	schemaPlace: SchemaPlaceAt | undefined,
	boxes: Box[],
	box: Box,
	row: Row,
	n: Counter
): string | undefined {
	if (!schemaPlace || !row.key) return undefined;
	const own = schemaPlace(rowPattern(boxes, box));
	if (!own || !requiredFields(own).includes(row.key)) return undefined;
	const lack = box.over - row.field.count;
	return lack > 0
		? t('structure.requiredMissing', { count: lack, n: n(lack) })
		: undefined;
}
