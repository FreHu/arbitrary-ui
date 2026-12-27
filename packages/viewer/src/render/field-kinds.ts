// Finds the kind of value a field holds, as the small icon before its label shows it (a card's lines,
// an object's fields): one icon per kind, wherever the field appears.
import type { FieldOptions } from '@arbitrary-ui/core/infer/aui';
import { isEmpty } from '@arbitrary-ui/core/infer/guards';
import { keyWords } from '@arbitrary-ui/core/infer/keys';
import { isPrimitive, shapeFor } from '@arbitrary-ui/core/infer/shape';
import {
	formatValue,
	type FormatOptions
} from '@arbitrary-ui/core/infer/values';
import type { Field } from '@arbitrary-ui/core/infer/structure';
import type { SpriteName } from './sprite';

export const FIELD_KINDS = [
	'text',
	'markdown',
	'number',
	'money',
	'date',
	'duration',
	'boolean',
	'chip',
	'email',
	'ip',
	'link',
	'id',
	'code',
	'color',
	'image',
	'object',
	'list',
	'json',
	'cut',
	'other'
] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const FIELD_ICON: Record<FieldKind, SpriteName> = {
	text: 'kind-text',
	markdown: 'kind-markdown',
	number: 'kind-number',
	money: 'kind-money',
	date: 'kind-date',
	duration: 'kind-duration',
	boolean: 'kind-boolean',
	chip: 'kind-chip',
	email: 'kind-email',
	ip: 'kind-id',
	link: 'kind-link',
	id: 'kind-id',
	code: 'kind-code',
	color: 'kind-color',
	image: 'kind-image',
	object: 'kind-object',
	list: 'kind-list',
	json: 'kind-json',
	cut: 'kind-cut',
	other: 'kind-other'
};

/** Matches the last words of a key that name an identifier: shown as written, read as one. */
const ID_WORDS = new Set([
	'id',
	'ids',
	'uuid',
	'guid',
	'key',
	'sku',
	'ean',
	'isbn',
	'iban'
]);

const isIdKey = (key: string | undefined) =>
	!!key && ID_WORDS.has(keyWords(key.split('.').at(-1) ?? key).at(-1) ?? '');

/** Finds what a formatted primitive is, by the kind the viewer settled on for it. */
function primitiveKind(
	key: string | undefined,
	value: unknown,
	parent: unknown,
	format: Omit<FormatOptions, 'now'>,
	fieldOptions: FieldOptions | undefined
): FieldKind | undefined {
	const f = formatValue(key, value, parent, format, fieldOptions);
	switch (f.kind) {
		case 'null':
			return undefined;
		case 'plain':
			return isIdKey(key) ? 'id' : 'text';
		case 'text':
		case 'multiline':
			return 'text';
		case 'markdown':
			return 'markdown';
		case 'number':
		case 'percent':
		case 'bytes':
			return 'number';
		case 'money':
			return 'money';
		case 'date':
			return 'date';
		case 'duration':
			return 'duration';
		case 'boolean':
			return 'boolean';
		case 'chip':
			return 'chip';
		case 'email':
			return 'email';
		case 'ip':
			return 'ip';
		case 'link':
			return 'link';
		case 'code':
		case 'aria':
			return 'code';
		case 'color':
			return 'color';
		case 'image':
			return 'image';
		case 'json':
			// Text that holds JSON names it; decoded base64 or a token reads as what it holds.
			if (!f.encoded) return 'json';
			if (f.encoded.as === 'cut') return 'cut';
			return Array.isArray(f.parsed) ? 'list' : 'object';
		default:
			// A plugin's kind: a sound, lyrics, a note.
			return 'other';
	}
}

/**
 * Finds the kind of a field merged over every place it occurs (core's structure): by its first value, read
 * in the object it sat in, as fieldKind reads one. A list of plain values reads as the preview reads
 * that list (a list, its words shown as chips or not), a list of objects as a list. Undefined
 * where every value is empty.
 */
export function mergedFieldKind(
	key: string | undefined,
	f: Field,
	format: Omit<FormatOptions, 'now'>
): FieldKind | undefined {
	if (f.list) {
		const item = f.list.item;
		const list = item.values.sample?.parent;
		if (item.object || item.list || item.map || !Array.isArray(list))
			return 'list';
		return fieldKind(key, list, undefined, format, undefined);
	}
	if (f.object || f.map) return 'object';
	const s = f.values.sample;
	return s && fieldKind(key, s.value, s.parent, format, undefined);
}

/** Finds the kind of a field's value; returns undefined for an empty one, which has none to show. */
export function fieldKind(
	key: string | undefined,
	value: unknown,
	parent: unknown,
	format: Omit<FormatOptions, 'now'>,
	fieldOptions: FieldOptions | undefined
): FieldKind | undefined {
	if (isEmpty(value)) return undefined;
	if (isPrimitive(value))
		return primitiveKind(key, value, parent, format, fieldOptions);
	const shape = shapeFor(value, key, fieldOptions?.view);
	switch (shape.kind) {
		case 'object':
			return 'object';
		// Several categories are a list: the category's own icon says one value.
		case 'chips':
			return 'list';
		case 'money':
			return 'money';
		case 'ref':
			return 'link';
		case 'empty':
			return shape.of === 'array' ? 'list' : 'object';
		case 'json':
			return Array.isArray(value) ? 'list' : 'object';
		default:
			return 'list';
	}
}
