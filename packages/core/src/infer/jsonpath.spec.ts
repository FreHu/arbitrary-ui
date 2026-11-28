import { describe, expect, it } from 'vitest';
import { pathPattern } from './aui';
import { parseMarkdown } from './markdown';
import {
	pointAt,
	QUERY_LEVELS,
	queryError,
	runQuery,
	selectedValue,
	type Match
} from './jsonpath';

// RFC 9535, Figure 1.
const store = {
	store: {
		book: [
			{
				category: 'reference',
				author: 'Nigel Rees',
				title: 'Sayings of the Century',
				price: 8.95
			},
			{
				category: 'fiction',
				author: 'Evelyn Waugh',
				title: 'Sword of Honour',
				price: 12.99
			},
			{
				category: 'fiction',
				author: 'Herman Melville',
				title: 'Moby Dick',
				isbn: '0-553-21311-3',
				price: 8.99
			},
			{
				category: 'fiction',
				author: 'J. R. R. Tolkien',
				title: 'The Lord of the Rings',
				isbn: '0-395-19395-8',
				price: 22.99
			}
		],
		bicycle: { color: 'red', price: 399 }
	}
};

const matches = (query: string): Match[] => {
	const r = runQuery(store, query);
	if ('error' in r) throw new Error(r.error.message);
	return r.matches;
};
const values = (query: string) => matches(query).map((m) => m.value);
const paths = (query: string) => matches(query).map((m) => pathPattern(m.path));

describe('runQuery: RFC 9535, Table 2', () => {
	it('the authors of all books in the store', () => {
		expect(values('$.store.book[*].author')).toEqual([
			'Nigel Rees',
			'Evelyn Waugh',
			'Herman Melville',
			'J. R. R. Tolkien'
		]);
	});

	it('all things in the store, which are some books and a red bicycle', () => {
		expect(paths('$.store.*')).toEqual(['$.store.book', '$.store.bicycle']);
	});

	it('the prices of everything in the store', () => {
		// The RFC leaves the order of an object's members open: json-p3 keeps the document's.
		expect(values('$.store..price')).toEqual([8.95, 12.99, 8.99, 22.99, 399]);
	});

	it('the third book, and the last', () => {
		expect(paths('$..book[2]')).toEqual(['$.store.book[2]']);
		expect(values('$..book[-1]')).toEqual([store.store.book[3]]);
	});

	it('all books with an ISBN number', () => {
		expect(paths('$..book[?@.isbn]')).toEqual([
			'$.store.book[2]',
			'$.store.book[3]'
		]);
	});

	it('all books cheaper than 10', () => {
		expect(values('$..book[?@.price<10].title')).toEqual([
			'Sayings of the Century',
			'Moby Dick'
		]);
	});

	it('a function: books whose author matches a pattern', () => {
		expect(values('$..book[?match(@.author, "J.*")].title')).toEqual([
			'The Lord of the Rings'
		]);
	});
});

describe('runQuery', () => {
	it('names each match by its path, a key with dots as one segment', () => {
		const r = runQuery({ diff: { 'count.added': 3 } }, "$.diff['count.added']");
		expect(r).toEqual({
			matches: [{ value: 3, path: ['diff', 'count.added'] }]
		});
	});

	it('reaches a markdown file’s parts as the app walks them: its blocks and their tables’ rows', () => {
		const doc = parseMarkdown(
			'# Rides\n\n| day | rides |\n|---|---|\n| 2026-10-30 | 1124 |\n| 2026-10-29 | 3012 |\n\nDone.\n'
		);
		expect(
			runQuery({ ...doc }, '$.blocks[*].rows[?@.rides > 2000].day')
		).toEqual({
			matches: [{ value: '2026-10-29', path: ['blocks', 1, 'rows', 1, 'day'] }]
		});
	});

	it('reads JSON cut short inside a value as the text it is', () => {
		const cut = { body: '{"orders":[{"id":1},{"id":2,"na' };
		expect(runQuery(cut, '$.body')).toEqual({
			matches: [{ value: cut.body, path: ['body'] }]
		});
	});

	it('finds nothing without failing', () => {
		expect(runQuery(store, '$.store.car')).toEqual({ matches: [] });
	});

	it('the root itself', () => {
		expect(runQuery(store, '$')).toEqual({
			matches: [{ value: store, path: [] }]
		});
	});

	it('an invalid query: the message and where it stopped', () => {
		expect(runQuery(store, '$.store.book[')).toEqual({
			error: { message: 'unexpected end of query', position: 13 }
		});
	});

	it('a valid query over a document deeper than it can search: how deep it can', () => {
		const nested = (levels: number) => {
			let doc: unknown = { x: 1 };
			for (let i = 0; i < levels; i++) doc = { a: doc };
			return doc;
		};
		expect(runQuery(nested(QUERY_LEVELS), '$..x')).toMatchObject({
			matches: [{ value: 1 }]
		});
		expect(runQuery(nested(QUERY_LEVELS + 1), '$..x')).toEqual({
			error: { message: expect.any(String), deeperThan: QUERY_LEVELS }
		});
	});
});

describe('queryError', () => {
	it('is undefined for a query that compiles', () => {
		expect(queryError('$..book[?@.price<10]')).toBeUndefined();
	});

	it('says what is wrong, and where', () => {
		// A query starts at the root: a bare name is not one.
		expect(queryError('store')).toEqual({
			message: expect.stringContaining("expected '$'"),
			position: 0
		});
		// count() takes nodes, not a value (RFC 9535, 2.4.3).
		expect(queryError('$[?count(1) > 0]')?.position).toBeTypeOf('number');
	});
});

describe('selectedValue', () => {
	it('one match: that value, where it is', () => {
		expect(selectedValue([{ value: 1, path: ['a', 0] }])).toEqual({
			value: 1,
			path: ['a', 0]
		});
	});

	it('several, or none: a list of them', () => {
		expect(
			selectedValue([
				{ value: 1, path: ['a'] },
				{ value: 2, path: ['b'] }
			])
		).toEqual({ value: [1, 2] });
		expect(selectedValue([])).toEqual({ value: [] });
		expect(
			selectedValue(
				[
					{ value: 1, path: ['a'] },
					{ value: 2, path: ['b'] }
				],
				(m) => m.path[0]
			)
		).toEqual({ value: ['a', 'b'] });
	});
});

describe('pointAt', () => {
	it('puts a caret under the position', () => {
		expect(pointAt('$.a[', 4)).toBe('$.a[\n    ^');
		expect(pointAt('$.a', undefined)).toBe('$.a');
	});
});
