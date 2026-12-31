import { describe, expect, it } from 'vitest';
import { placedOptions, queried } from './as-shown';
import { EACH, resolveOptions, type AuiOptions, type Path } from './aui';
import type { Renamed } from './aui-rename';
import { columnRenamed } from './column-renamed';
import { renameColumn } from './edit-table';
import { valueAt } from './guards';
import { followed, renamedLine, RenamesMade } from './waiting-renames';
import { parseResponse } from './wire';

const MASK = { mask: 'redact' } as const;
const fence = (name: string, head: string, rows = '1,2\n') =>
	`\`\`\`csv${name && ` #${name}`}\n${head}\n${rows}\`\`\`\n\n`;

/** Holds a data file open in an editor, with its aui file: renamed by the page, changed by whoever, saved. */
class Open {
	readonly made = new RenamesMade();
	readonly name: string;
	text: string;
	aui: string;

	constructor(text: string, aui: object, name = 'a.md') {
		this.text = text;
		this.aui = JSON.stringify(aui);
		this.name = name;
	}

	value(text = this.text) {
		return parseResponse(text, this.name).value;
	}

	/** Finds the tables: a CSV's own, a markdown file's in turn. */
	tables(): Path[] {
		if (this.name.endsWith('.csv')) return [[]];
		const value = queried(this.value());
		return Array.from({ length: 30 }, (_, i) => i).flatMap((i) =>
			['value', 'rows']
				.map((f): Path => ['blocks', i, f])
				.filter((p) => Array.isArray(valueAt(value, p)))
		);
	}

	/** Renames a column of the `nth` table, as the page does. */
	rename(from: string, to: string, nth = 0) {
		const table = this.tables()[nth];
		const format = this.name.endsWith('.csv') ? 'csv' : 'markdown';
		const edit = renameColumn(this.text, table, from, to, format);
		if (edit.refused) throw new Error(`${from} → ${to}: ${edit.refused}`);
		const r = columnRenamed(this.value(), table, from, to);
		const line = renamedLine(this.text, edit.text, edit.range.start);
		this.text = edit.text;
		this.made.add(r, line, this.text);
		return this;
	}

	save() {
		this.aui = this.shown();
		this.made.saved(this.text);
		return this;
	}

	/** Gives the aui file as the page goes by it. */
	shown(): string {
		return followed(this.aui, this.made.waiting(this.text)).text;
	}

	/** Gives the options a column of the `nth` table shows by. */
	at(column: string, nth = 0) {
		const options = placedOptions(
			this.value(),
			JSON.parse(this.shown()) as AuiOptions
		);
		return resolveOptions(options, [...this.tables()[nth], EACH, column]);
	}
}

/** Checks `holds` on the page before the save, and on what the save wrote. */
function before(open: Open, holds: () => void) {
	holds();
	open.save();
	holds();
	expect(open.shown()).toBe(open.aui);
}

describe('renames made before one save', () => {
	const two = fence('', 'email,n') + fence('', 'email,n');

	it.each([
		['two names', 'buyer', 'seller'],
		['one name', 'buyer', 'buyer']
	])(
		'keep the mask of a bare key in two tables, given %s',
		(_, first, second) => {
			for (const text of [
				two,
				`# A\n\n${fence('', 'email,n')}# B\n\n${fence('', 'email,n')}`
			]) {
				const open = new Open(text, { email: MASK });
				open.rename('email', first).rename('email', second, 1);
				before(open, () => {
					expect(open.at(first)).toEqual(MASK);
					expect(open.at(second, 1)).toEqual(MASK);
				});
			}
		}
	);

	it.each([
		['bare keys', (n: string) => n],
		['paths', (n: string) => `$[].${n}`]
	])('leave each column its own options, by %s', (_, key) => {
		const name = { label: 'Whole', mask: 'redact' };
		const first = { label: 'Given' };
		const aui = { [key('name')]: name, [key('first')]: first };
		const open = new Open('name,first\n1,2\n', aui, 'a.csv');
		open.rename('name', 'full_name').rename('first', 'name');
		before(open, () => {
			expect(open.at('full_name')).toEqual(name);
			expect(open.at('name')).toEqual(first);
		});
	});

	it('leave each its own where two swap their names by a third', () => {
		const aui = { a: { label: 'A', ...MASK }, b: { label: 'B' } };
		const open = new Open('a,b\n1,2\n', aui, 'a.csv');
		open.rename('a', 'x').rename('b', 'a').rename('x', 'b');
		before(open, () => {
			expect(open.at('b')).toEqual(aui.a);
			expect(open.at('a')).toEqual(aui.b);
		});
	});

	it.each([
		['a line', 'More words.\n\n'],
		['another table', fence('', 'id,k')],
		['a table with the same heading', fence('', 'email,n')]
	])('hold where %s is typed above the table since', (_, above) => {
		for (const name of ['', 'people']) {
			const open = new Open(fence(name, 'email,n'), { email: MASK });
			open.rename('email', 'mail');
			open.text = above + open.text;
			const nth = open.tables().length - 1;
			before(open, () => {
				expect(open.at('mail', nth)).toMatchObject(MASK);
				if (above.includes('email'))
					expect(open.at('email', 0)).toMatchObject(MASK);
			});
		}
	});

	it('hold for a column of empty cells, and a table with no rows', () => {
		const empty = new Open('email,n\n,1\n,2\n', { email: MASK }, 'a.csv');
		empty.rename('email', 'mail');
		before(empty, () => expect(empty.at('mail')).toEqual(MASK));
		const none = new Open('| email | n |\n| --- | --- |\n', { email: MASK });
		none.rename('email', 'mail').save();
		expect(JSON.parse(none.aui)).toEqual({ mail: MASK });
	});

	it('hold under the names the text has where the heading was changed otherwise since', () => {
		const open = new Open('email,n\n1,2\n', { email: MASK }, 'a.csv');
		open.rename('email', 'mail');
		open.text = 'mail,n,more\n1,2,3\n';
		before(open, () => expect(open.at('mail')).toEqual(MASK));
		expect(JSON.parse(open.aui)).toEqual({ mail: MASK });
	});

	it('are done once saved: a column added after leaves the aui file as it is', () => {
		const csv = new Open('email,n\n1,2\n', { email: MASK }, 'a.csv');
		csv.rename('email', 'mail').save();
		const md = new Open(two, { email: MASK });
		md.rename('email', 'buyer').rename('email', 'seller', 1).save();
		for (const open of [csv, md]) {
			const { aui } = open;
			open.text = open.text.replaceAll(/^(\w+,n)$/gm, '$1,more');
			expect(open.made.waiting(open.text).renames).toEqual([]);
			expect(open.save().aui).toBe(aui);
		}
	});
});

it.each([[true], [false]])(
	'follows a → x, b → a, a → y, saved after each: %s',
	(each) => {
		const aui = { a: { label: 'A', ...MASK }, b: { label: 'B', ...MASK } };
		const open = new Open('a,b\n1,2\n', aui, 'a.csv');
		for (const [from, to] of [
			['a', 'x'],
			['b', 'a'],
			['a', 'y']
		]) {
			open.rename(from, to);
			if (each) open.save();
		}
		before(open, () => {
			expect(open.at('x')).toEqual(aui.a);
			expect(open.at('y')).toEqual(aui.b);
		});
	}
);

describe('a text that has not all of the renames', () => {
	const AUI = { email: MASK };
	const open = () => new Open('email,n\n1,2\n', AUI, 'a.csv');

	it('is undone, reverted and made again, before the save and past it', () => {
		const o = open();
		const texts = [o.text];
		for (const [from, to] of [
			['email', 'mail'],
			['mail', 'post']
		])
			texts.push(o.rename(from, to).text);
		for (const [i, column] of [
			'email',
			'mail',
			'post',
			'mail',
			'email'
		].entries()) {
			o.text = texts[i > 2 ? 4 - i : i];
			expect(o.at(column)).toEqual(MASK);
			expect(JSON.parse(o.save().aui)).toEqual({ [column]: MASK });
		}
	});

	it('is the start of the next rename, where some were undone', () => {
		const o = open();
		const first = o.text;
		o.rename('email', 'mail').save();
		o.text = first;
		o.rename('email', 'post');
		before(o, () => expect(o.at('post')).toEqual(MASK));
		expect(JSON.parse(o.aui)).toEqual({ post: MASK });
	});

	it('is followed from there where a heading was changed otherwise before a rename', () => {
		const o = open();
		o.rename('email', 'mail');
		o.text = 'mail,n,more\n1,2,3\n';
		o.rename('mail', 'post');
		before(o, () => expect(o.at('post')).toEqual(MASK));
	});

	it('keeps the mask where it is undone past the save, and a column deleted', () => {
		const o = new Open('email,n,k\n1,2,3\n', AUI, 'a.csv');
		o.rename('email', 'mail').save();
		o.text = 'email,n\n1,2\n';
		expect(o.at('email')).toEqual(MASK);
		expect(o.save().at('email')).toEqual(MASK);
	});

	it('keeps the mask where a column was deleted between two renames, and the last undone', () => {
		const o = new Open('email,n,k\n1,2,3\n', AUI, 'a.csv');
		o.rename('email', 'mail');
		o.text = 'mail,n\n1,2\n';
		const { text } = o;
		o.rename('n', 'count');
		o.text = text;
		before(o, () => expect(o.at('mail')).toEqual(MASK));
	});

	it('leaves the aui file where it is, saved with a heading that is none of its names', () => {
		const o = open();
		const { text } = o.rename('email', 'mail').save();
		o.text = 'email,n\n1,2\n';
		o.save().text = 'emai,n\n1,2\n';
		o.save().text = text;
		before(o, () => expect(o.at('mail')).toEqual(MASK));
	});

	it.each([
		['once', ['mail']],
		['twice', ['mail', 'post']]
	])(
		'keeps the mask where a column renamed %s has its first name back, one was deleted, and another is renamed',
		(_, names) => {
			const o = new Open('email,n,k\n1,2,3\n', AUI, 'a.csv');
			let from = 'email';
			for (const to of names) {
				o.rename(from, to);
				from = to;
			}
			o.text = 'email,n\n1,2\n';
			o.rename('n', 'count');
			before(o, () => expect(o.at('email')).toEqual(MASK));
			expect(JSON.parse(o.aui)).toEqual(AUI);
		}
	);

	it('keeps the mask where options are written for the new name before the save', () => {
		const o = open().rename('email', 'mail');
		o.aui = JSON.stringify({ ...AUI, mail: { label: 'Contact' } });
		before(o, () =>
			expect(o.at('mail')).toEqual({ ...MASK, label: 'Contact' })
		);
		expect(JSON.parse(o.aui)).toEqual({ mail: { ...MASK, label: 'Contact' } });
	});

	it('is the same renamed there and back', () => {
		const o = open();
		o.rename('email', 'mail').rename('mail', 'email');
		expect(o.shown()).toBe(o.aui);
	});
});

it('leaves the options under every name for a view saved meanwhile', () => {
	const o = new Open('a,b\n1,2\n', { a: MASK, b: { label: 'B' } }, 'a.csv');
	const first = o.text;
	o.rename('a', 'x').rename('b', 'a').rename('x', 'b');
	const waiting = o.made.waiting(o.text);
	o.aui = followed(o.aui, { ...waiting, every: true }).text;
	const swapped = o.text;
	o.text = first;
	expect(o.at('a')).toMatchObject(MASK);
	o.text = swapped;
	before(o, () => expect(o.at('b')).toMatchObject(MASK));
});

it('follows a markdown block by its fence', () => {
	const o = new Open(fence('sales', 'a,b'), { '$.blocks.sales[].a': MASK });
	const r: Renamed = { kind: 'block', from: 'sales', to: 'orders' };
	const after = o.text.replace('#sales', '#orders');
	const line = renamedLine(o.text, after, o.text.indexOf('sales'));
	o.text = after;
	o.made.add(r, line, o.text);
	before(o, () => expect(o.at('a')).toEqual(MASK));
	expect(JSON.parse(o.aui)).toEqual({ '$.blocks.orders[].a': MASK });
});
