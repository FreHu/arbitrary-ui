import { describe, expect, it } from 'vitest';
import { parseAui } from './aui';
import { itemKeyField, itemNote, noteOn, withNote } from './notes';

describe('notes on items', () => {
	it('find the items by their key: an ID before a name, the given one when it is a key', () => {
		const rows = [
			{ name: 'Ann', id: 'E1', team: 'A' },
			{ name: 'Bob', id: 'E2', team: 'A' }
		];
		expect(itemKeyField(rows)).toBe('id');
		expect(itemKeyField(rows, 'name')).toBe('name');
		expect(itemKeyField(rows, 'team')).toBe('id');
		expect(itemKeyField([{ team: 'A' }, { team: 'A' }])).toBeUndefined();
	});

	it('read from the aui file: a text for the item, or texts per field', () => {
		const notes = parseAui(
			'{ "$": { "notes": { "E09": "Left.", "E17": { "salary": "Raise." } } } }'
		).auiOptions.$.notes;
		expect(noteOn(notes, 'E09')).toBe('Left.');
		expect(noteOn(notes, 'E17', 'salary')).toBe('Raise.');
		expect(noteOn(notes, 'E17')).toBeUndefined();
		expect(parseAui('{ "$": { "notes": { "E1": 3 } } }').errors).toHaveLength(
			1
		);
	});

	it('write a note on an item, on a value, and take it away with empty text', () => {
		let notes = withNote(undefined, 'E1', undefined, 'Test record.', 'id');
		expect(notes).toEqual({ E1: 'Test record.' });
		notes = withNote(notes, 'E1', 'salary', 'Corrected.', 'id');
		expect(notes).toEqual({ E1: { id: 'Test record.', salary: 'Corrected.' } });
		expect(itemNote(notes, 'E1', 'id')).toBe('Test record.');
		notes = withNote(notes, 'E1', 'salary', ' ', 'id');
		expect(notes).toEqual({ E1: 'Test record.' });
		expect(withNote(notes, 'E1', undefined, '', 'id')).toEqual({});
	});
});
