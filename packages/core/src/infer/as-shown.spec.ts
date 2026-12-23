import { describe, expect, it } from 'vitest';
import { parseAui } from './aui';
import {
	asShown,
	exportedPart,
	masked,
	maskedMatches,
	selectMatches,
	shownPart
} from './as-shown';
import { MarkdownDoc, parseMarkdown } from './markdown';
import { readAsShown } from './shown-table';
import { REDACTED } from './values/mask';

const auiOptions = (text: string) => parseAui(text).auiOptions;
const matchesOf = (value: unknown, query: string) => {
	const r = selectMatches(value, query);
	if ('error' in r) throw new Error(r.error.message);
	return r.matches;
};

const USERS = {
	users: [
		{ name: 'Ann', email: 'ann@x.com' },
		{ name: 'Bo', email: 'bo@x.com' }
	]
};
const EMAILS = auiOptions('{"$.users[].email": {"mask": "redact"}}');

describe('the document as shown', () => {
	it('selects on the values as read, then masks what it found', () => {
		const query = "$.users[?@.email=='ann@x.com']";
		expect(shownPart(USERS, [], matchesOf(USERS, query), EMAILS)).toEqual({
			value: { name: 'Ann', email: REDACTED },
			path: ['users', 0],
			count: 1
		});
	});

	it('masks several matches each at its place, then the list by its own paths', () => {
		const shown = shownPart(
			USERS,
			[],
			matchesOf(USERS, '$.users[*]'),
			auiOptions(
				'{"$.users[].email": {"mask": "redact"}, "$[].name": {"mask": "redact"}}'
			)
		);
		expect(shown).toEqual({
			value: [
				{ name: REDACTED, email: REDACTED },
				{ name: REDACTED, email: REDACTED }
			],
			count: 2
		});
	});

	it('masks a part at the place it was selected from', () => {
		expect(shownPart(USERS.users, ['users'], undefined, EMAILS).value).toEqual([
			{ name: 'Ann', email: REDACTED },
			{ name: 'Bo', email: REDACTED }
		]);
		// readAsShown, under the report and formula trial, does the same with --select's part.
		expect(readAsShown(USERS.users, EMAILS, undefined, ['users']).doc).toEqual([
			{ name: 'Ann', email: REDACTED },
			{ name: 'Bo', email: REDACTED }
		]);
	});

	it('leaves a markdown file whole: no unwrapping turns its table into something else', () => {
		const doc = parseMarkdown(
			['| name | size |', '| --- | --- |', '| a | 1 |', '| b | 2 |', ''].join(
				'\n'
			)
		);
		const shown = readAsShown(doc, {});
		expect(shown.doc).toBe(doc);
		expect(asShown(doc, {}).doc.value).toBe(doc);
	});

	it('keeps each $id’s target, as the page has it', () => {
		const dotnet = {
			$id: '1',
			$values: [{ $id: '2', name: 'Ann' }, { $ref: '2' }]
		};
		const { ids } = readAsShown(dotnet, {});
		expect(ids.get('2')).toEqual({ $id: '2', name: 'Ann' });
	});

	it('reads a markdown file’s matches from the file masked whole, its block names placed', () => {
		const doc = parseMarkdown(
			[
				'```csv #sales',
				'name,email',
				'Ann,ann@x.com',
				'```',
				'',
				'| email |',
				'| --- |',
				'| [bo@x.com](mailto:bo@x.com) |',
				''
			].join('\n')
		);
		expect(doc).toBeInstanceOf(MarkdownDoc);
		const options = auiOptions(
			'{"$.blocks.sales[].email": {"mask": "redact"}, "$.blocks[1].rows[].email": {"mask": "email"}}'
		);
		const found = maskedMatches(
			doc,
			[],
			matchesOf(doc, '$.blocks[*]'),
			options
		);
		expect(found[0].value).toMatchObject({
			value: [{ name: 'Ann', email: REDACTED }]
		});
		// A table's markup goes with its masked cells.
		expect(found[1].value).toMatchObject({
			rows: [{ email: 'b•••@x.com' }],
			markup: {}
		});
		expect(JSON.stringify(found)).not.toContain('bo@x.com');
	});

	it('an export carries the part, masked, and options that don’t select again', () => {
		const options = auiOptions(
			'{"$": {"select": "$.users[0]", "heading": "Users"}, "$.users[].email": {"mask": "redact"}}'
		);
		expect(
			exportedPart(USERS, options, [], matchesOf(USERS, '$.users[0]'))
		).toEqual({
			value: { name: 'Ann', email: REDACTED },
			path: ['users', 0],
			auiOptions: { ...options, $: { heading: 'Users' } }
		});
		// Nothing found: nothing carried, and the page says so as the app does.
		expect(exportedPart(USERS, options, [], [])).toEqual({
			value: null,
			auiOptions: options
		});
	});
});

describe('a comparison with masks', () => {
	const options = (view: object = {}) =>
		auiOptions(JSON.stringify({ $: view, pin: { mask: 'redact' } }));
	const sides = {
		a: { ann: { pin: 1234 }, bob: { pin: 5 }, list: [{ pin: 7 }, { pin: 8 }] },
		b: { ann: { pin: 4321 }, bob: { pin: 5 }, list: [{ pin: 8 }] }
	};

	it('tells apart values that look the same, and no others', () => {
		expect(masked(sides, options({ view: 'pivot' }))).toEqual({
			a: {
				ann: { pin: REDACTED },
				bob: { pin: REDACTED },
				list: [{ pin: REDACTED }, { pin: `${REDACTED} (2)` }]
			},
			b: {
				ann: { pin: `${REDACTED} (2)` },
				bob: { pin: REDACTED },
				list: [{ pin: `${REDACTED} (2)` }]
			}
		});
	});

	it('does so for environments in one file, and not in a table', () => {
		const envs = { dev: { pin: 1 }, prod: { pin: 2 } };
		expect(masked({ envs }, options())).toEqual({
			envs: { dev: { pin: REDACTED }, prod: { pin: `${REDACTED} (2)` } }
		});
		expect(masked([{ pin: 1 }, { pin: 2 }], options())).toEqual([
			{ pin: REDACTED },
			{ pin: REDACTED }
		]);
	});

	it('comes out the same masked again, as an exported page does', () => {
		const once = masked(sides, options({ view: 'pivot' }));
		expect(masked(once, options({ view: 'pivot' }))).toEqual(once);
	});
});

describe('a comparison a query finds', () => {
	it('tells its masked values apart as the document opened whole does', () => {
		const at = (password: string) => ({ host: 'db1', password });
		const config = {
			development: at('old-secret'),
			production: at('new-secret')
		};
		const { auiOptions } = parseAui('{"password": {"mask": "redact"}}');
		const [found] = maskedMatches(
			{ config },
			[],
			[{ path: ['config'], value: config }],
			auiOptions
		);
		expect(found.value).toEqual({
			development: at(REDACTED),
			production: at(`${REDACTED} (2)`)
		});
	});
});

describe('two texts compared', () => {
	const md = (token: string) => `---\ntoken: "${token}"\n---\n# Keys\n`;
	const pair = { a: md('sk_live_aaaaaaaaaaaa'), b: md('sk_live_bbbbbbbbbbbb') };

	it('an export carries each text masked as written, a markdown front matter field by its name', () => {
		const options = auiOptions(
			'{ "$": { "view": "diff", "language": "md" }, "token": { "mask": "redact" } }'
		);
		const part = exportedPart(pair, options, [], undefined).value as Record<
			string,
			string
		>;
		expect(part.a).toBe(md(REDACTED));
		expect(part.b).toBe(md(`${REDACTED} (2)`));
	});

	it('leaves a pair with nothing masked as it is', () => {
		const options = auiOptions('{ "$": { "view": "diff", "language": "md" } }');
		expect(exportedPart(pair, options, [], undefined).value).toBe(pair);
	});
});

describe('the column summary of a Parquet file', () => {
	const file = {
		columns: [
			{ column: 'city', type: 'STRING', empty: 0, min: 'Brno', max: 'Praha' },
			{
				column: 'email',
				type: 'STRING',
				empty: 0,
				min: 'ann@x.com',
				max: 'zoe@x.com',
				distinct: 2,
				values: ['ann@x.com', 'zoe@x.com']
			}
		],
		people: [{ city: 'Brno' }, { city: 'Praha', email: 'ann@x.com' }]
	};
	const [city] = file.columns;
	const left = { column: 'email', type: 'STRING', empty: 0, distinct: 2 };

	it.each(['email', '$.people[].email', '$.people[1].email', '$.people[*].*'])(
		'tells no value of a column masked by %s',
		(mask) => {
			const out = masked(file, { [mask]: { mask: 'email' } }) as typeof file;
			expect(out.columns[1]).toEqual(left);
			if (!mask.endsWith('*')) expect(out.columns[0]).toBe(city);
		}
	);

	it('nor of one masked with all rows, or whose rows weren’t read', () => {
		const rows = masked(file, { '$.people': { mask: 'redact' } });
		expect(JSON.stringify(rows)).not.toMatch(/@|Brno/);
		const unread = { ...file, people: [] };
		const out = masked(unread, { email: { mask: 'redact' } });
		expect(JSON.stringify(out)).not.toContain('@');
	});

	it.each([
		'$.columns',
		'$.columns[1]',
		'$.columns[*].min',
		'$.columns[1].values[0]'
	])('nor where %s picks it', (query) => {
		const part = shownPart(file, [], matchesOf(file, query), {
			'$.people[].email': { mask: 'redact' }
		});
		expect(JSON.stringify(part.value)).not.toContain('@');
	});

	it('stays as it is where nothing is masked', () => {
		expect(masked(file, { phone: { mask: 'redact' } })).toBe(file);
	});
});
