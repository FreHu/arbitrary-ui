import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import { EACH, type Path } from './aui';
import {
	objectsUnder,
	placeOfCell,
	unnestPattern,
	splitLeftOut
} from './unnest';

const rows = (
	value: unknown,
	pattern: Path,
	titleAt?: (list: Path) => string | undefined
) => objectsUnder(value, pattern, { top: 'Top level', titleAt }).rows;

const companies = [
	{
		name: 'Acme',
		departments: [
			{
				name: 'Platform',
				projects: [{ name: 'Core', tasks: [{ key: 'T1' }, { key: 'T2' }] }]
			},
			{ name: 'Sales', projects: [{ name: 'Leads', tasks: [{ key: 'T3' }] }] }
		]
	},
	{
		name: 'Beta',
		departments: [{ name: 'Ops', projects: [{ tasks: [{ key: 'T4' }] }] }]
	}
];
const tasks = unnestPattern(['departments', 'projects', 'tasks']);

describe('objectsUnder', () => {
	it('leads from a table of objects through each list named in turn', () => {
		expect(tasks).toEqual([
			EACH,
			'departments',
			EACH,
			'projects',
			EACH,
			'tasks'
		]);
	});

	it('starts each row with a column per list it hangs from, naming the parent there', () => {
		expect(rows(companies, tasks)).toEqual([
			{
				'Top level': 'Acme',
				departments: 'Platform',
				projects: 'Core',
				key: 'T1'
			},
			{
				'Top level': 'Acme',
				departments: 'Platform',
				projects: 'Core',
				key: 'T2'
			},
			{
				'Top level': 'Acme',
				departments: 'Sales',
				projects: 'Leads',
				key: 'T3'
			},
			// A project without a name is named by its place in its list.
			{ 'Top level': 'Beta', departments: 'Ops', projects: '#1', key: 'T4' }
		]);
	});

	it('names the top column by the key the table sits under', () => {
		const found = objectsUnder(companies, tasks, {
			top: 'Top level',
			at: ['companies']
		});
		expect(Object.keys(found.rows[0])[0]).toBe('companies');
	});

	it('says where each row and each parent sits, from the top of the document', () => {
		const found = objectsUnder(companies, tasks, {
			top: 'Top level',
			at: ['companies']
		});
		expect(found.places[2]).toEqual([
			'companies',
			0,
			'departments',
			1,
			'projects',
			0,
			'tasks',
			0
		]);
		expect(placeOfCell(found, 2, 'key')).toEqual([
			'companies',
			0,
			'departments',
			1,
			'projects',
			0,
			'tasks',
			0,
			'key'
		]);
		expect(placeOfCell(found, 2, 'departments')).toEqual([
			'companies',
			0,
			'departments',
			1
		]);
		expect(placeOfCell(found, 2, 'companies')).toEqual(['companies', 0]);
	});

	it('leaves out a list every row shares a parent in, or whose name a field has', () => {
		expect(Object.keys(rows([companies[0]], tasks)[0])).toEqual([
			'departments',
			'projects',
			'key'
		]);
		const clash = structuredClone(companies);
		clash[1].departments[0].projects[0].tasks[0] = {
			key: 'T4',
			projects: 'its own'
		} as never;
		expect(Object.keys(rows(clash, tasks)[0])).toEqual([
			'Top level',
			'departments',
			'key'
		]);
	});

	it('keeps the objects themselves where there is no parent to name', () => {
		const orders = [{ id: 1 }, { id: 2 }];
		const found = rows({ orders }, ['orders']);
		expect(found).toEqual(orders);
		expect(found[1]).toBe(orders[1]);
	});

	it('names a parent without a title by its first short text, or the field its title option names', () => {
		const commits = [
			{
				sha: '5326299',
				at: '2026-11-20T10:00:00Z',
				message: 'Fix the total when a cart holds a free item and a discount',
				files: [{ path: 'a.ts' }]
			},
			{
				sha: '32b7beb',
				at: '2026-11-21T10:00:00Z',
				message: 'Export invoices',
				files: [{ path: 'b.ts' }]
			}
		];
		const pattern = ['commits', EACH, 'files'];
		expect(rows({ commits }, pattern).map((r) => r.commits)).toEqual([
			'5326299',
			'32b7beb'
		]);
		const titled = rows({ commits }, pattern, (list) =>
			list.join() === 'commits' ? 'message' : undefined
		);
		// A title the aui file states wins at any length.
		expect(titled.map((r) => r.commits)).toEqual([
			'Fix the total when a cart holds a free item and a discount',
			'Export invoices'
		]);
	});

	it('names a parent by a stated title past 40 characters, as a test report’s file paths', () => {
		const files = ['a', 'b'].map((f) => ({
			status: 'passed',
			name: `D:/work/project/packages/core/src/infer/${f}.spec.ts`,
			assertionResults: [{ title: `test in ${f}` }]
		}));
		const at = ['testResults', EACH, 'assertionResults'];
		expect(
			rows({ testResults: files }, at, (list) =>
				list.join() === 'testResults' ? 'name' : undefined
			).map((r) => r.testResults)
		).toEqual(files.map((f) => f.name));
	});

	it('names a parent by its name or path at any length, before a short text that repeats', () => {
		const files = ['a', 'b'].map((f) => ({
			status: 'passed',
			message: '',
			name: `D:/work/project/packages/core/src/infer/${f}.spec.ts`,
			assertionResults: [{ title: `test in ${f}` }]
		}));
		const at = ['testResults', EACH, 'assertionResults'];
		expect(rows({ testResults: files }, at).map((r) => r.testResults)).toEqual(
			files.map((f) => f.name)
		);
		const suites = ['a', 'b'].map((f) => ({
			result: 'ok',
			filePath: `tests/checkout/payments/${f}-with-a-long-name.test.ts`,
			tests: [{ ok: true }]
		}));
		expect(
			rows({ suites }, ['suites', EACH, 'tests']).map((r) => r.suites)
		).toEqual(suites.map((s) => s.filePath));
	});

	it('names a parent by its first short text before a category', () => {
		const suites = ['checkout', 'search'].map((area) => ({
			type: 'suite',
			area,
			cases: [{ ok: true }]
		}));
		expect(
			rows({ suites }, ['suites', EACH, 'cases']).map((r) => r.suites)
		).toEqual(['checkout', 'search']);
	});

	it("names a map's parents by their keys, and numbers lists of one name", () => {
		const users = { u1: { orders: [{ id: 1 }] }, u2: { orders: [{ id: 2 }] } };
		expect(rows({ users }, ['users', EACH, 'orders'])).toEqual([
			{ users: 'u1', id: 1 },
			{ users: 'u2', id: 2 }
		]);
		const tree = {
			children: [
				{
					name: 'a',
					children: [
						{ name: 'b', children: [{ id: 1 }] },
						{ name: 'c', children: [{ id: 2 }] }
					]
				}
			]
		};
		expect(
			rows(tree, ['children', EACH, 'children', EACH, 'children'])
		).toEqual([
			{ 'children 2': 'b', id: 1 },
			{ 'children 2': 'c', id: 2 }
		]);
	});
});

describe('splitLeftOut', () => {
	const said = (value: unknown, ...lists: string[]) =>
		splitLeftOut(value, lists);
	const empty = (count: number, list: string) =>
		t('table.splitWithout', { count, n: String(count), list });
	const plain = (count: number, list: string) =>
		t('table.splitPlain', { count, n: String(count), list });

	it('counts the items whose list is empty or missing, and what a list holds that is no object', () => {
		const orders = [
			{ id: 1, lines: [{ sku: 'a' }, 'gift', { sku: 'b' }] },
			{ id: 2, lines: [] },
			{ id: 3 },
			{ id: 4, lines: null },
			{ id: 5, lines: { sku: 'c' } }
		];
		expect(said(orders, 'lines')).toEqual([
			empty(3, 'lines'),
			plain(1, 'lines')
		]);
		expect(said([orders[0]], 'lines')).toEqual([plain(1, 'lines')]);
		expect(said([orders[4]], 'lines')).toEqual([]);
	});

	it('says it of each list on the way', () => {
		const companies = [
			{ departments: [{ projects: [{ n: 1 }] }, { projects: [] }] },
			{ departments: [] }
		];
		expect(said(companies, 'departments', 'projects')).toEqual([
			empty(1, 'departments'),
			empty(1, 'projects')
		]);
		expect(said({ a: { l: [] }, b: { l: [{ n: 1 }] } }, 'l')).toEqual([
			empty(1, 'l')
		]);
	});
});
