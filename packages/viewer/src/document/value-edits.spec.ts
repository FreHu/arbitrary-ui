// Edits a text that someone else changes meanwhile: an edit goes to what it was started on, or nowhere.
import { describe, expect, it, vi } from 'vitest';
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { TextFormat } from '@arbitrary-ui/core/infer/locate';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import type { ValueEditing } from '../render/context';
import { ValueEdits } from './value-edits.svelte';
import { random } from '@arbitrary-ui/core/infer/infer-testing';

/** Holds a file open in a viewer, as its host has it. */
class Open {
	#shown: { text: string; value: unknown };
	/** Holds the file's text, ahead of what shows while `slow`. */
	text: string;
	/** Has the page show a write only when `shows` is called, as VS Code's preview does. */
	slow = false;
	readonly edits: ValueEdits;

	readonly name: string;
	/** Says Edit is on. */
	on = true;

	constructor(text: string, name: string, format: TextFormat) {
		this.text = text;
		this.name = name;
		this.#shown = this.#read();
		this.edits = new ValueEdits(() => ({
			on: this.on,
			...this.#shown,
			format,
			name,
			write: (c) => {
				expect(c.of).toBe(this.text);
				expect(this.text.slice(c.start, c.end)).toBe(c.was);
				this.text =
					this.text.slice(0, c.start) + c.text + this.text.slice(c.end);
				if (!this.slow) this.shows();
				return Promise.resolve(undefined);
			}
		}));
	}
	#read = (text = this.text) => ({
		text,
		value: parseResponse(text, this.name).value
	});
	/** Has the page show the file's text, or the one it had before, as a host behind the writes does. */
	shows(text?: string) {
		this.#shown = this.#read(text);
	}
	/** Has another program write the file. */
	becomes(text: string) {
		this.text = text;
		this.shows();
	}
}

describe('changes made faster than the host shows them', () => {
	it('go into the text with those before, though the page shows it between two of them', async () => {
		const g = new Open('id,word\n1,a\n2,b\n3,c\n', 'a.csv', 'csv');
		g.slow = true;
		expect(await g.edits.write([0, 'word'], 'aa')).toBeUndefined();
		const between = g.text;
		expect(await g.edits.write([1, 'word'], 'bb')).toBeUndefined();
		g.shows(between);
		expect(await g.edits.write([2, 'word'], 'cc')).toBeUndefined();
		expect(g.text).toBe('id,word\n1,aa\n2,bb\n3,cc\n');
	});

	it('don’t hide a text taken back elsewhere, once the page has shown them', async () => {
		const was = 'id,word\n1,a\n2,b\n';
		const g = new Open(was, 'a.csv', 'csv');
		g.slow = true;
		await g.edits.write([0, 'word'], 'aa');
		g.shows();
		expect(g.edits.written([0, 'word'])).toBe('aa');
		g.becomes(was);
		expect(await g.edits.write([1, 'word'], 'bb')).toBeUndefined();
		expect(g.text).toBe('id,word\n1,a\n2,bb\n');
	});
});

type Rows = string[];
/** Holds a table of the lines `rows`, each an id and a word, in each format. */
const formats: Record<
	string,
	{
		name: string;
		format: TextFormat;
		write: (rows: Rows) => string;
		row: (i: number) => Path;
	}
> = {
	CSV: {
		name: 'a.csv',
		format: 'csv',
		write: (rows) => `id,word\n${rows.join('\n')}\n`,
		row: (i) => [i]
	},
	JSON: {
		name: 'a.json',
		format: 'json',
		write: (rows) =>
			`[\n${rows
				.map((r) => r.split(','))
				.map(([id, word]) => `\t{ "id": ${id}, "word": "${word}" }`)
				.join(',\n')}\n]\n`,
		row: (i) => [i]
	},
	'a markdown table': {
		name: 'a.md',
		format: 'markdown',
		write: (rows) =>
			`# Words\n\n| id | word |\n| - | - |\n${rows
				.map((r) => `| ${r.replace(',', ' | ')} |`)
				.join('\n')}\n`,
		row: (i) => ['blocks', 1, 'rows', i]
	}
};
const ROWS = ['1,aaa', '2,bbb', '3,ccc'];

/** Lists what someone else does to the file while row 2 is being edited, and whether the edit can follow. */
const changes: [string, Rows, follows: boolean][] = [
	['adds a row on top', ['9,new', ...ROWS], true],
	['adds a row right above', ['1,aaa', '9,new', '2,bbb', '3,ccc'], true],
	['adds a row below', [...ROWS, '9,new'], true],
	['removes the row above', ROWS.slice(1), true],
	['removes the row itself', ['1,aaa', '3,ccc'], false],
	['changes the value', ['1,aaa', '2,xyz', '3,ccc'], false],
	['sorts the rows', ['3,ccc', '2,bbb', '1,aaa'], false],
	['changes a row above and one below', ['1,x', '2,bbb', '3,y'], false],
	['writes the same text again', ROWS, true]
];

describe.each(Object.entries(formats))(
	'in %s',
	(_, { name, format, write, row }) => {
		const cell = [...row(1), 'word'];
		const open = () => new Open(write(ROWS), name, format);
		const with2 = (rows: Rows, by: (r: string) => string | undefined) =>
			write(rows.flatMap((r) => (r.startsWith('2,') ? (by(r) ?? []) : [r])));

		describe.each(changes)('someone %s', (_what, rows, follows) => {
			it('while a cell is open', async () => {
				const f = open();
				const field = f.edits.started();
				f.becomes(write(rows));
				const problem = await field.write(cell, 'mine');
				expect(problem).toBe(follows ? undefined : t('table.editStale'));
				expect(f.text).toBe(
					follows ? with2(rows, () => '2,mine') : write(rows)
				);
				// The field shows over its own row, or is told that nobody knows where that is.
				const again = open();
				const shown = again.edits.started();
				again.becomes(write(rows));
				const at = rows.indexOf('2,bbb');
				expect(shown.now(cell)).toEqual(
					follows ? [...row(at), 'word'] : undefined
				);
			});

			it('before Ctrl+Z takes a change back', async () => {
				const f = open();
				await f.edits.write(cell, 'mine');
				const theirs = rows.map((r) => (r === '2,bbb' ? '2,mine' : r));
				f.becomes(write(theirs));
				await f.edits.undo();
				expect(f.text).toBe(follows ? write(rows) : write(theirs));
				await f.edits.redo();
				expect(f.text).toBe(write(theirs));
			});
		});

		it.each(changes)(
			'someone %s while a row’s menu is open',
			async (_w, rows, follows) => {
				const f = open();
				const menu = f.edits.started();
				f.becomes(write(rows));
				await menu.deleteItem(row(1));
				const gone = with2(rows, () => undefined);
				// Someone changed the row's value: the row isn't the one the menu was opened on.
				expect(f.text).toBe(follows ? gone : write(rows));
			}
		);

		// JSON's columns aren't changed in place.
		if (format !== 'json')
			it('a column renamed goes by the text it was asked on', async () => {
				const f = open();
				const menu = f.edits.started();
				f.becomes(write([...ROWS, '9,new']));
				expect(
					await menu.renameColumn(row(0).slice(0, -1), 'word', 'name')
				).toBeUndefined();
				expect(f.text).toBe(write([...ROWS, '9,new']).replace('word', 'name'));

				const g = open();
				const late = g.edits.started();
				const theirs = g.text.replace('word', 'term');
				g.becomes(theirs);
				expect(
					await late.renameColumn(row(0).slice(0, -1), 'word', 'name')
				).toBe(t('table.editStale'));
				expect(g.text).toBe(theirs);
			});

		it('several changes are taken back one after another over a row added on top', async () => {
			const f = open();
			await f.edits.write(cell, 'longer than it was');
			await f.edits.write([...row(2), 'word'], 'x');
			await f.edits.write([...row(0), 'word'], 'first');
			f.becomes(
				f.text.replace(
					write(['1,first']).slice(write([]).trimEnd().length),
					(r) => r
				)
			);
			const top = write(['9,new', '1,first', '2,longer than it was', '3,x']);
			f.becomes(top);
			for (let i = 0; i < 3; i++) await f.edits.undo();
			expect(f.text).toBe(write(['9,new', ...ROWS]));
			for (let i = 0; i < 3; i++) await f.edits.redo();
			expect(f.text).toBe(top);
		});

		describe('a field opened before the page shows the reader’s last change', () => {
			const [id, word] = [
				[...row(1), 'id'],
				[...row(1), 'word']
			];

			it('stays on its value once it does, in the same row too', async () => {
				const f = open();
				f.slow = true;
				await f.edits.write(id, '22');
				const field = f.edits.started();
				expect(field.now(word)).toEqual(word);
				f.shows();
				expect(field.now(word)).toEqual(word);
				expect(await field.write(word, 'mine')).toBeUndefined();
				expect(f.text).toBe(write(['1,aaa', '22,mine', '3,ccc']));
				await f.edits.undo();
				await f.edits.undo();
				expect(f.text).toBe(write(ROWS));
			});

			it('writes before the page shows either, and a third stays too', async () => {
				const f = open();
				f.slow = true;
				await f.edits.write(id, '22');
				const second = f.edits.started();
				expect(await second.write(word, 'longer')).toBeUndefined();
				const third = f.edits.started();
				f.shows();
				expect(third.now([...row(2), 'word'])).toEqual([...row(2), 'word']);
				expect(await third.write([...row(2), 'word'], 'x')).toBeUndefined();
				expect(f.text).toBe(write(['1,aaa', '22,longer', '3,x']));
			});

			it('opens on the value just written, not the one the page still shows', async () => {
				const f = open();
				f.slow = true;
				await f.edits.write(word, 'mine');
				const again = f.edits.started();
				expect(again.written(word)).toBe('mine');
				f.shows();
				expect(again.now(word)).toEqual(word);
				expect(await again.write(word, 'mine too')).toBeUndefined();
				expect(f.text).toBe(write(['1,aaa', '2,mine too', '3,ccc']));
			});

			it('still closes where someone else changed its row meanwhile', async () => {
				const f = open();
				f.slow = true;
				await f.edits.write(id, '22');
				const field = f.edits.started();
				f.becomes(write(['1,aaa', '22,theirs', '3,ccc']));
				expect(field.now(word)).toBeUndefined();
			});
		});

		it('a second change goes in though the page doesn’t show the first yet', async () => {
			const f = open();
			f.slow = true;
			const first = f.edits.write(cell, 'longer');
			const second = f.edits.started().write([...row(2), 'word'], 'last');
			expect(await Promise.all([first, second])).toEqual([
				undefined,
				undefined
			]);
			expect(f.text).toBe(write(['1,aaa', '2,longer', '3,last']));
			await f.edits.undo();
			expect(f.text).toBe(write(['1,aaa', '2,longer', '3,ccc']));
		});
	}
);

describe('in a markdown text', () => {
	const TEXT = 'Intro.\n\nFirst one.\n\n- [ ] milk\n- [ ] bread\n\nLast.\n';
	const open = () => new Open(TEXT, 'a.md', 'markdown');
	/** Lists the edits: what each does, and what it leaves of TEXT. */
	const edits: [
		string,
		(e: ValueEditing) => Promise<string | undefined>,
		(text: string) => string
	][] = [
		[
			'a paragraph',
			(e) => e.writeProse(['blocks', 0, 'text', 1], 'Mine.'),
			(s) => s.replace('First one.', 'Mine.')
		],
		[
			'a task',
			(e) => e.toggleTask(['blocks', 0, 'text', 2], 1),
			(s) => s.replace('[ ] bread', '[x] bread')
		],
		[
			'a new paragraph after one',
			(e) => e.insertProse(['blocks', 0, 'text', 1], 'New.'),
			(s) => s.replace('First one.\n', 'First one.\n\nNew.\n')
		]
	];

	it.each(edits)('%s goes on where it is', async (_, write, done) => {
		for (const theirs of [
			`# Title\n\n${TEXT}`,
			`| a |\n| - |\n| 1 |\n\n${TEXT}`,
			`${TEXT}\nThe end.\n`,
			TEXT.replace('Intro.\n\n', '')
		]) {
			const f = open();
			const field = f.edits.started();
			f.becomes(theirs);
			expect(await write(field)).toBeUndefined();
			expect(f.text).toBe(done(theirs));
			await f.edits.undo();
			expect(f.text).toBe(theirs);
		}
	});

	it.each(edits)(
		'%s is refused where its own part changed',
		async (_, write) => {
			const f = open();
			const field = f.edits.started();
			const theirs = TEXT.replace('First one.', 'Theirs.').replace(
				'bread',
				'rye'
			);
			f.becomes(theirs);
			expect(await write(field)).toBe(t('table.editStale'));
			expect(f.text).toBe(theirs);
		}
	);

	it('a cell in a block of data goes on with the block', async () => {
		const block = '```csv\nid,word\n1,aaa\n2,bbb\n```\n';
		const f = new Open(`Intro.\n\n${block}`, 'a.md', 'markdown');
		const field = f.edits.started();
		const cell = ['blocks', 1, 'value', 1, 'word'];
		const theirs = `Intro.\n\n| a |\n| - |\n| 1 |\n\n${block.replace('1,aaa', '0,new\n1,aaa')}`;
		f.becomes(theirs);
		expect(field.now(cell)).toEqual(['blocks', 2, 'value', 2, 'word']);
		expect(await field.write(cell, 'mine')).toBeUndefined();
		expect(f.text).toBe(theirs.replace('bbb', 'mine'));
	});

	it('follows an element past the reader’s own change of the one before it, not shown yet', async () => {
		const f = open();
		f.slow = true;
		// Read as two paragraphs once it shows, the second as it was: nobody could tell by the texts alone.
		await f.edits.writeProse(['blocks', 0, 'text', 0], 'Intro.\n\nFirst one.');
		const field = f.edits.started();
		const at = ['blocks', 0, 'text', 1];
		expect(field.now(at)).toEqual(at);
		f.shows();
		expect(field.now(at)).toEqual(['blocks', 0, 'text', 2]);
		expect(await field.writeProse(at, 'Mine.')).toBeUndefined();
		expect(f.text).toBe(TEXT.replace('First one.', 'First one.\n\nMine.'));
	});

	it('puts a new paragraph after the one just changed', async () => {
		const f = open();
		f.slow = true;
		await f.edits.writeProse(['blocks', 0, 'text', 1], 'Changed.');
		const field = f.edits.started();
		f.shows();
		expect(
			await field.insertProse(['blocks', 0, 'text', 1], 'New.')
		).toBeUndefined();
		expect(f.text).toBe(TEXT.replace('First one.', 'Changed.\n\nNew.'));
	});

	it('goes by the text the page shows while the host already has a newer one', async () => {
		const theirs = `# Title\n\n${TEXT}`;
		let text = theirs;
		const edits = new ValueEdits(() => ({
			on: true,
			text: TEXT,
			latest: text,
			value: undefined,
			format: 'markdown',
			name: 'a.md',
			write: (c) => {
				expect(c.of).toBe(text);
				text = text.slice(0, c.start) + c.text + text.slice(c.end);
				return Promise.resolve(undefined);
			}
		}));
		expect(edits.prose(['blocks', 0, 'text', 1])).toBe('First one.');
		await edits.writeProse(['blocks', 0, 'text', 1], 'Mine.');
		expect(text).toBe(theirs.replace('First one.', 'Mine.'));
	});

	it('tells where an element, an item, a block and front matter are now', () => {
		const f = open();
		const field = f.edits.started();
		f.becomes(`| a |\n| - |\n| 1 |\n\n${TEXT}`);
		expect(field.now(['blocks', 0, 'text', 1])).toEqual([
			'blocks',
			1,
			'text',
			1
		]);
		expect(field.now(['blocks', 0, 'text', 2, 1])).toEqual([
			'blocks',
			1,
			'text',
			2,
			1
		]);
		expect(field.now(['frontMatter'])).toEqual(['frontMatter']);
	});
});

describe('several changes in one write, at random', () => {
	interface Item {
		id: number;
		n: number;
		status: string;
	}
	const WORDS = ['open', 'done', 'open', 'open', 'new'];
	/** Writes the items as each kind of file holds them, and says where the status of the one at `i` is. */
	const kinds: Record<
		string,
		{
			name: string;
			format: TextFormat;
			write: (items: Item[]) => string;
			at: (item: Item, i: number) => Path;
			read: (value: never) => Partial<Item>[];
		}
	> = {
		'CSV, the status last': {
			name: 'a.csv',
			format: 'csv',
			write: (items) =>
				`id,n,status\n${items.map((x) => `${x.id},${x.n},${x.status}\n`).join('')}`,
			at: (_, i) => [i],
			read: (value) => value
		},
		'CSV, the status first': {
			name: 'a.csv',
			format: 'csv',
			write: (items) =>
				`status,n,id\n${items.map((x) => `${x.status},${x.n},${x.id}`).join('\n')}`,
			at: (_, i) => [i],
			read: (value) => value
		},
		'JSON over several lines': {
			name: 'a.json',
			format: 'json',
			write: (items) =>
				`[\n${items.map((x) => `  {\n    "status": "${x.status}",\n    "n": ${x.n},\n    "id": ${x.id}\n  }`).join(',\n')}\n]\n`,
			at: (_, i) => [i],
			read: (value) => value
		},
		'JSON, in a list inside each item': {
			name: 'a.json',
			format: 'json',
			write: (items) =>
				`{"orders": [${items.map((x) => `{"in": [{"status": "${x.status}"}], "id": ${x.id}, "n": ${x.n}}`).join(', ')}]}`,
			at: (_, i) => ['orders', i, 'in', 0],
			read: (value: { orders: { id: number; in: [Partial<Item>] }[] }) =>
				value.orders.map((o) => ({ id: o.id, status: o.in[0].status }))
		},
		'JSON, by key': {
			name: 'a.json',
			format: 'json',
			write: (items) =>
				`{\n${items.map((x) => `  "k${x.id}": { "status": "${x.status}", "n": ${x.n} }`).join(',\n')}\n}\n`,
			at: (item) => [`k${item.id}`],
			read: (value: Record<string, Partial<Item>>) =>
				Object.entries(value).map(([k, x]) => ({
					...x,
					id: Number(k.slice(1))
				}))
		},
		'JSON in a markdown block': {
			name: 'a.md',
			format: 'markdown',
			write: (items) =>
				`# T\n\n\`\`\`json\n[${items.map((x) => `{"status": "${x.status}", "id": ${x.id}, "n": ${x.n}}`).join(',\n')}]\n\`\`\`\n`,
			at: (_, i) => ['blocks', 1, 'value', i],
			read: (value: { blocks: { value: Partial<Item>[] }[] }) =>
				value.blocks[1].value
		},
		'a markdown table': {
			name: 'a.md',
			format: 'markdown',
			write: (items) =>
				`# T\n\n| id | n | status |\n| - | - | - |\n${items.map((x) => `| ${x.id} | ${x.n} | ${x.status} |\n`).join('')}`,
			at: (_, i) => ['blocks', 1, 'rows', i],
			read: (value: { blocks: { rows: Partial<Item>[] }[] }) =>
				value.blocks[1].rows
		}
	};

	/** Gives the same numbers below `n` on every run. */
	const dice = (seed: number) => {
		const r = random(seed);
		return (n: number) => Math.floor(r() * n);
	};

	/** Removes, adds, moves or changes `count` items, as an agent would before it writes the file once. */
	function changed(
		items: Item[],
		count: number,
		roll: ReturnType<typeof dice>
	) {
		const out = items.map((x) => ({ ...x }));
		for (let i = 0; i < count; i++) {
			const at = roll(out.length + 1);
			const kind = roll(4);
			const item = { id: 10 + i, n: roll(3), status: WORDS[roll(5)] };
			if (kind === 0) out.splice(at, 0, item);
			else if (at === out.length) out.push(item);
			else if (kind === 1 && out.length > 1) out.splice(at, 1);
			else if (kind === 2) out[at].n = roll(3);
			else out.splice(roll(out.length), 0, ...out.splice(at, 1));
		}
		return out;
	}

	it.each(Object.entries(kinds))(
		'%s: an edit goes to its own item or nowhere, and so does Ctrl+Z',
		async (_, k) => {
			const roll = dice(7);
			const landed = { written: 0, refused: 0, undone: 0 };
			for (let run = 0; run < 250; run++) {
				const items = Array.from({ length: 2 + roll(5) }, (_x, i) => ({
					id: i + 1,
					n: roll(3),
					status: WORDS[roll(5)]
				}));
				const at = roll(items.length);
				const mine = items[at];
				const path = [...k.at(mine, at), 'status'];
				const file = new Open(k.write(items), k.name, k.format);
				const undoes = run % 2 === 1;
				if (undoes) {
					await file.edits.write(path, 'MINE');
					items[at] = { ...mine, status: 'MINE' };
				}
				const edit = file.edits.started();
				const now = changed(items, 1 + roll(3), roll);
				const text = k.write(now);
				file.becomes(text);
				if (undoes) await file.edits.undo();
				else await edit.write(path, 'MINE');
				if (file.text === text) {
					landed.refused++;
					continue;
				}
				landed[undoes ? 'undone' : 'written']++;
				const status = undoes ? mine.status : 'MINE';
				const held = k.read(parseResponse(file.text, k.name).value as never);
				expect(held.map((x) => [Number(x.id), x.status])).toEqual(
					now.map((x) => [x.id, x.id === mine.id ? status : x.status])
				);
			}
			// It isn't kept right by refusing everything.
			expect(landed.written).toBeGreaterThan(25);
			expect(landed.undone).toBeGreaterThan(25);
		}
	);
});

describe('with Edit off', () => {
	const TEXT =
		'---\na: 1\n---\nIntro.\n\n- [ ] milk\n\n| id | word |\n| - | - |\n| 1 | aaa |\n\n```csv #x\nn\n1\n```\n';
	const table = ['blocks', 1, 'rows'];
	const intro = ['blocks', 0, 'text', 0];
	/**
	 * Calls each member of ValueEditing in a way that writes with editing on, or that never does. Typed by its
	 * keys: a new one has to be listed here to compile.
	 */
	const calls: Record<
		keyof ValueEditing,
		{ writes?: true; run: (e: ValueEditing) => unknown }
	> = {
		write: { writes: true, run: (e) => e.write([...table, 0, 'word'], 'x') },
		addItem: { writes: true, run: (e) => e.addItem(table, 'id', '2') },
		deleteItem: { writes: true, run: (e) => e.deleteItem([...table, 0]) },
		newItemField: { run: (e) => e.newItemField(table) },
		item: { run: (e) => e.item([...table, 0]) },
		addColumn: { writes: true, run: (e) => e.addColumn(table, 'n', 'id') },
		deleteColumn: { writes: true, run: (e) => e.deleteColumn(table, 'id') },
		renameColumn: {
			writes: true,
			run: (e) => e.renameColumn(table, 'id', 'key')
		},
		nameBlock: {
			writes: true,
			run: (e) => e.nameBlock(['blocks', 2, 'value'], 'y')
		},
		writeProse: { writes: true, run: (e) => e.writeProse(intro, 'Mine.') },
		insertProse: { writes: true, run: (e) => e.insertProse(intro, 'New.') },
		toggleTask: {
			writes: true,
			run: (e) => e.toggleTask(['blocks', 0, 'text', 1], 0)
		},
		finish: { run: (e) => e.finish() },
		landed: { run: (e) => e.landed() },
		opened: { run: (e) => e.opened(() => Promise.resolve(true)) },
		started: { run: (e) => e.started() },
		now: { run: (e) => e.now(intro) },
		columnSamples: {
			run: (e) => [...e.columnSamples([0, 'price'], () => true)]
		},
		turnsToText: { run: (e) => e.turnsToText([0, 'price'], 'x') },
		asTyped: { run: (e) => e.asTyped },
		typed: {
			writes: true,
			run: (e) => e.typed(() => e.writeProse(intro, 'Mine.'))
		},
		takeBack: { run: (e) => e.takeBack() },
		keep: { run: (e) => e.keep() },
		behind: { run: (e) => e.behind },
		proseWritten: { run: (e) => e.proseWritten(0) },
		prose: { run: (e) => e.prose(intro) },
		table: { run: (e) => e.table(table) },
		written: { run: (e) => e.written([...table, 0, 'word']) },
		refused: { run: (e) => e.refused([...table, 0, 'word'], 'aaa') },
		on: { run: (e) => e.on },
		typing: { run: (e) => e.typing },
		landing: { run: (e) => e.landing }
	};

	it.each(Object.entries(calls))(
		'%s writes nothing, from the document or from an editing started before',
		async (_, { writes, run }) => {
			const f = new Open(TEXT, 'a.md', 'markdown');
			const before = f.edits.started();
			f.on = false;
			for (const e of [f.edits, before]) {
				const said = await run(e);
				if (writes) expect(said).toBe(t('table.editOff'));
			}
			expect(f.text).toBe(TEXT);
			f.on = true;
			expect(await run(f.edits)).not.toBe(t('table.editOff'));
			if (writes) expect(f.text).not.toBe(TEXT);
			else expect(f.text).toBe(TEXT);
		}
	);

	it('Undo and Redo wait until it is on again', async () => {
		const f = new Open(TEXT, 'a.md', 'markdown');
		await f.edits.writeProse(intro, 'Mine.');
		const mine = f.text;
		f.on = false;
		await f.edits.undo();
		expect(f.text).toBe(mine);
		f.on = true;
		await f.edits.undo();
		expect(f.text).toBe(TEXT);
		f.on = false;
		await f.edits.redo();
		expect(f.text).toBe(TEXT);
		f.on = true;
		await f.edits.redo();
		expect(f.text).toBe(mine);
	});
});

describe('a field an item leaves out', () => {
	it('is taken back and made again, once filled', async () => {
		const text = '[{ "a": 1, "b": 2 }, { "a": 3 }]';
		const f = new Open(text, 'a.json', 'json');
		expect(await f.edits.write([1, 'b'], '4')).toBeUndefined();
		const filled = f.text;
		expect(filled).not.toBe(text);
		await f.edits.undo();
		expect(f.text).toBe(text);
		await f.edits.redo();
		expect(f.text).toBe(filled);
	});
});

it('has the page shown again once a value typed over is what it was, though it is written again', async () => {
	let text = 'w\naa\nbb\n';
	const settled = vi.fn();
	const edits = new ValueEdits(() => ({
		on: true,
		text,
		value: parseResponse(text, 'a.csv').value,
		format: 'csv',
		name: 'a.csv',
		asTyped: { settled },
		write: (c) => {
			text = c.of.slice(0, c.start) + c.text + c.of.slice(c.end);
			return Promise.resolve(undefined);
		}
	}));
	const field = edits.started();
	await field.typed(() => field.write([0, 'w'], 'x'));
	await field.takeBack(true);
	expect(settled).not.toHaveBeenCalled();
	await field.write([0, 'w'], 'aa');
	await field.keep();
	expect(settled).toHaveBeenCalledOnce();
	expect(text).toBe('w\naa\nbb\n');
});
