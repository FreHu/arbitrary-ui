import { describe, expect, it } from 'vitest';
import { examplesFrom } from './examples';

const text = (s: string) => async () => s;

describe('examplesFrom', () => {
	const list = examplesFrom({
		data: {
			'./01-tables/01-orders.json': text('[]'),
			'./01-tables/labels.json': text('{}'),
			'./02-charts/05-bars.json': text('[]')
		},
		folders: {
			'./01-tables/09-pair/a.json': text('[]'),
			'./01-tables/09-pair/labels.json': text('{}')
		},
		folderLabels: {
			'./labels.json': text('every'),
			'./01-tables/labels.json': text('tables')
		}
	});
	const byId = (id: string) => list.find((e) => e.id === id)!;
	const loaded = (id: string) =>
		Promise.all((byId(id).folderLabels ?? []).map((l) => l()));

	it('never lists a labels.json as an example', () => {
		expect(list.map((e) => e.id).sort()).toEqual([
			'01-orders',
			'05-bars',
			'09-pair'
		]);
	});

	it("words an example by its category's labels.json, then the one beside the categories", async () => {
		expect(await loaded('01-orders')).toEqual(['tables', 'every']);
		expect(await loaded('05-bars')).toEqual(['every']);
	});

	it('gives a folder example the labels above its own, which stay among its files', async () => {
		expect(await loaded('09-pair')).toEqual(['tables', 'every']);
		expect(Object.keys(byId('09-pair').files!)).toContain('labels.json');
	});
});
