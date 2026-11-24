import { describe, expect, it } from 'vitest';
import {
	exampleFromLink,
	examplesFrom,
	sortExamples,
	type Example
} from './examples';

const text = (s: string) => async () => s;

describe('examplesFrom', () => {
	const list = examplesFrom({
		data: {
			'./tables/orders.json': text('[]'),
			'./tables/labels.json': text('{}'),
			'./charts/bars.json': text('[]')
		},
		folders: {
			'./tables/pair/a.json': text('[]'),
			'./tables/pair/labels.json': text('{}')
		},
		folderLabels: {
			'./labels.json': text('every'),
			'./tables/labels.json': text('tables')
		}
	});
	const byId = (id: string) => list.find((e) => e.id === id)!;
	const loaded = (id: string) =>
		Promise.all((byId(id).folderLabels ?? []).map((l) => l()));

	it('never lists a labels.json as an example', () => {
		expect(list.map((e) => e.id).sort()).toEqual(['bars', 'orders', 'pair']);
	});

	it("words an example by its category's labels.json, then the one beside the categories", async () => {
		expect(await loaded('orders')).toEqual(['tables', 'every']);
		expect(await loaded('bars')).toEqual(['every']);
	});

	it('gives a folder example the labels above its own, which stay among its files', async () => {
		expect(await loaded('pair')).toEqual(['tables', 'every']);
		expect(Object.keys(byId('pair').files!)).toContain('labels.json');
	});
});

describe('the order examples show in', () => {
	const ids = (list: Example[]) => list.map((e) => `${e.category}/${e.id}`);
	const app = examplesFrom(
		{
			data: {
				'./tables/wide.json': text('[]'),
				'./tables/orders.json': text('[]'),
				'./tables/zebra.json': text('[]'),
				'./tables/apples.json': text('[]'),
				'./graphs/flights.json': text('[]'),
				'./misc/notes.json': text('[]')
			}
		},
		{ examples: { tables: ['orders', 'wide'] } }
	);
	const plugin = examplesFrom(
		{ data: { './audio/song.json': text('[]') } },
		{ after: { audio: 'tables' } }
	);

	it('is the categories as listed, then the examples each category lists, the rest alphabetically', () => {
		expect(ids(sortExamples(app, ['tables', 'graphs']))).toEqual([
			'tables/orders',
			'tables/wide',
			'tables/apples',
			'tables/zebra',
			'graphs/flights',
			'misc/notes'
		]);
	});

	it("puts a plugin's category right after the one it names", () => {
		expect(
			ids(sortExamples([...app, ...plugin], ['tables', 'graphs'])).filter(
				(id) => !id.startsWith('tables/')
			)
		).toEqual(['audio/song', 'graphs/flights', 'misc/notes']);
	});

	it('finds an example a link names by its id', () => {
		expect(exampleFromLink(app, 'wide')?.category).toBe('tables');
		expect(exampleFromLink(app, 'nothing')).toBeUndefined();
	});
});
