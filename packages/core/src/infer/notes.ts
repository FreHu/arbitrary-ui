// Keeps notes on a list's items, in the aui file: each item found by its key, never by its place, so a
// line inserted doesn't move a note to another item.
import type { ItemNotes } from './aui';
import { keyCandidates } from './diff';
import { isPlainObject } from './guards';
import { isPrimitive } from './shape';
import { setOwn } from './record';

/**
 * Picks the field a list's items are told apart by, for notes kept by item: `by` when its values are
 * all different, else the best key the list has (an ID before a name). None when no field is.
 */
export function itemKeyField(
	rows: readonly Record<string, unknown>[],
	by?: string
): string | undefined {
	const candidates = keyCandidates(
		rows as Record<string, unknown>[],
		rows as Record<string, unknown>[],
		{ every: true }
	);
	return by !== undefined && candidates.includes(by) ? by : candidates[0];
}

/** Finds the note on the item `key`, or, with `field`, on its value of that field. */
export function noteOn(
	notes: ItemNotes | undefined,
	key: string,
	field?: string
): string | undefined {
	const n = notes?.[key];
	if (field === undefined) return typeof n === 'string' ? n : undefined;
	return isPlainObject(n) ? n[field] : undefined;
}

/**
 * Finds the note the value `field` of an item shows: the item's on its key field's, else the value's own.
 * None for an item without a key, in a list with no field to tell its items apart by (itemKeyField).
 */
export function noteShown(
	notes: ItemNotes | undefined,
	cells: Record<string, unknown>,
	keyField: string | undefined,
	field: string
): string | undefined {
	if (!notes || keyField === undefined) return undefined;
	const v = cells[keyField];
	const key = isPrimitive(v) ? String(v ?? '') : '';
	if (!key) return undefined;
	return field === keyField
		? itemNote(notes, key, keyField)
		: noteOn(notes, key, field);
}

/**
 * Writes `text` as the note on the item `key` or, with `field`, on its value of that field; empty
 * text takes the note away. An item holds a note of its own or notes on its fields, so a note on a
 * field of an item noted as a whole keeps that one under the key field's name.
 */
export function withNote(
	notes: ItemNotes | undefined,
	key: string,
	field: string | undefined,
	text: string,
	keyField: string
): ItemNotes {
	const out: ItemNotes = { ...notes };
	const was = out[key];
	const byField: Record<string, string> =
		typeof was === 'string' ? { [keyField]: was } : { ...was };
	const t = text.trim();
	if (field === undefined || field === keyField) {
		if (Object.keys(byField).some((f) => f !== keyField)) {
			if (t) setOwn(byField, keyField, t);
			else delete byField[keyField];
			setOwn(out, key, byField);
		} else if (t) setOwn(out, key, t);
		else delete out[key];
		return out;
	}
	if (t) setOwn(byField, field, t);
	else delete byField[field];
	const fields = Object.keys(byField);
	if (!fields.length) delete out[key];
	else if (fields.length === 1 && fields[0] === keyField)
		setOwn(out, key, byField[keyField]);
	else setOwn(out, key, byField);
	return out;
}

/** Finds the note on an item as a whole: its own text, or its key field's. */
export const itemNote = (
	notes: ItemNotes | undefined,
	key: string,
	keyField: string
) => noteOn(notes, key) ?? noteOn(notes, key, keyField);
