import { describe, expect, it } from 'vitest';
import { described } from './described';
import { applied, editsBetween, moved, valuesIn } from './draft';

/** Says what turns `from` into `to`, in the file `name`; checks that it does. */
function changes(name: string, from: string, to: string) {
	const edits = editsBetween(from, to, valuesIn(name, from));
	expect(applied(from, edits)).toBe(to);
	return described(edits);
}

describe('editsBetween', () => {
	it('counts each value of a line, not the line', () => {
		expect(
			changes(
				'a.json',
				'[\n{"a": "Hollow Ridge", "b": 12, "c": null}\n]',
				'[\n{"a": "Low Ridge", "b": 9, "c": null}\n]'
			)
		).toBe('line 2: Hollow → Low; line 2: 12 → 9');
	});

	it('keeps a value with marks of its format in it whole', () => {
		expect(changes('a.csv', 'a;b\n1;4,50\n', 'a;b\n1;9,75\n')).toBe(
			'line 2: 4,50 → 9,75'
		);
		expect(changes('a.csv', 'a;b\n1;x\n', 'a;b\n1;"y; ""z"""\n')).toMatch(
			/^line 2: x → [^;]*y; /
		);
		expect(changes('a.json', '["one"]', String.raw`["say \"hi\""]`)).toMatch(
			/^line 1: one → say/
		);
	});

	it('finds an added item and a change far from it as two', () => {
		const from = 'id,name\n1,a\n2,b\n3,c\n';
		expect(changes('a.csv', from, 'id,name\n1,z\n2,b\n3,c\n4,d\n')).toBe(
			'line 2: a → z; line 5: added 4,d'
		);
		expect(changes('a.csv', from, 'id,name\n1,a\n3,c\n')).toBe(
			'line 3: removed 2,b'
		);
	});

	it('says a ticked box with its brackets', () => {
		expect(changes('a.md', '- [ ] Pack\n', '- [x] Pack\n')).toBe(
			'line 1: [ ] → [x]'
		);
	});

	it('takes a file sorted anew as it is', () => {
		const rows = Array.from({ length: 9000 }, (_, i) => `${i},${i * 7}`);
		const from = rows.join('\n');
		const to = rows.toReversed().join('\n');
		const edits = editsBetween(from, to, valuesIn('a.csv', from));
		expect(edits.length).toBeGreaterThan(0);
		expect(applied(from, edits)).toBe(to);
	});
});

describe('moved', () => {
	const from = 'a,b\r\n1,x\r\n2,y\r\n3,z\r\n';
	const values = valuesIn('a.csv', from);
	const mine = editsBetween(from, from.replace('2,y', '2,mine'), values);

	it('puts edits among changes on the lines above and below', () => {
		const to = 'a,b\r\n0,new\r\n1,theirs\r\n2,y\r\n3,theirs\r\n';
		const m = moved(mine, from, to, values);
		if ('clash' in m) throw new Error('clash');
		expect(applied(to, m.edits)).toBe(to.replace('2,y', '2,mine'));
		expect(m.edits[0].line).toBe(4);
	});

	it('names the edit whose line changed too', () => {
		const m = moved(mine, from, from.replace('2,y', '2,theirs'), values);
		expect(m).toMatchObject({ clash: { line: 3 } });
	});
});
