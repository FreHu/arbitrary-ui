import { describe, expect, it } from 'vitest';
import {
	EACH,
	resolveOptions,
	type AuiOptions
} from '@arbitrary-ui/core/infer/aui';
import { columnKey } from '@arbitrary-ui/core/infer/shape';
import {
	choiceEdits,
	shownOptions,
	isKeptChoices,
	ViewChoices,
	type ChoiceBase
} from './view-choices.svelte';

const total = columnKey('total');

/** Runs the round trip: the choices' edits, and the options as shown from them. */
function trip(choices: ViewChoices, base: ChoiceBase) {
	const edits = choiceEdits(choices.list, base);
	return { edits, options: shownOptions(base.auiOptions, edits) };
}

describe('the reader’s choices, as options shown and as edits', () => {
	it('a choice shows in the options and is what Save view writes', () => {
		const choices = new ViewChoices();
		choices.set(['orders'], 'sort', [{ by: total, dir: 'desc' }]);
		const { edits, options } = trip(choices, { auiOptions: {} });
		expect(edits).toEqual([
			{
				pattern: '$.orders',
				option: 'sort',
				value: [{ by: total, dir: 'desc' }]
			}
		]);
		expect(resolveOptions(options, ['orders'])?.sort).toEqual([
			{ by: total, dir: 'desc' }
		]);
	});

	it('a choice in one row’s table is every row’s, in the options and in the edits', () => {
		const choices = new ViewChoices();
		choices.set(['orders', 3, 'lines', EACH, total], 'width', 160);
		const { edits, options } = trip(choices, { auiOptions: {} });
		expect(edits.map((e) => e.pattern)).toEqual(['$.orders[].lines[].total']);
		expect(
			resolveOptions(options, ['orders', 0, 'lines', 7, total])?.width
		).toBe(160);
	});

	it('columns read under other names take their choices along, a table’s that names them too', () => {
		const [a, b] = ['column 1', 'column 2'].map(columnKey);
		const choices = new ViewChoices();
		choices.set([EACH, a], 'label', 'City');
		choices.set([EACH, b], 'filter', null);
		choices.set([], 'sort', [{ by: b, dir: 'desc' }]);
		choices.set([], 'columns', [b, a]);
		choices.set([], 'compute', { twice: '`column 2` * 2' });
		choices.set([], 'pageSize', 50);
		choices.renameColumns([
			['column 1', 'town'],
			['column 2', 'unit price']
		]);
		expect(choices.chosen([EACH, columnKey('town')], 'label')).toBe('City');
		expect(choices.chosen([EACH, a], 'label')).toBeUndefined();
		expect(
			choices.chosen([EACH, columnKey('unit price')], 'filter')
		).toBeNull();
		expect(choices.chosen([], 'sort')).toEqual([
			{ by: 'unit price', dir: 'desc' }
		]);
		expect(choices.chosen([], 'columns')).toEqual(['unit price', 'town']);
		expect(choices.chosen([], 'compute')).toEqual({
			twice: '`unit price` * 2'
		});
		expect(choices.chosen([], 'pageSize')).toBe(50);
	});

	it('a side of a comparison renamed keeps the choices on its values', () => {
		const choices = new ViewChoices();
		choices.set(['Pasted 1', 'sub'], 'mask', 'redact', { exact: true });
		choices.set(['Pasted 2', 'sub'], 'format', 'text');
		choices.renameSide('Pasted 1', 'works');
		expect(choices.chosen(['works', 'sub'], 'mask', { exact: true })).toBe(
			'redact'
		);
		expect(
			choices.chosen(['Pasted 1', 'sub'], 'mask', { exact: true })
		).toBeUndefined();
		expect(choices.chosen(['Pasted 2', 'sub'], 'format')).toBe('text');
	});

	it('a choice the options already make is no edit', () => {
		const auiOptions: AuiOptions = { '$.orders': { pageSize: 50 } };
		const choices = new ViewChoices();
		choices.set(['orders'], 'pageSize', 50);
		expect(trip(choices, { auiOptions }).edits).toEqual([]);
	});

	it('nor is one the schema makes', () => {
		const choices = new ViewChoices();
		choices.set(['orders', EACH, total], 'label', 'Sum');
		const schemaOptions: AuiOptions = { '$.orders[].total': { label: 'Sum' } };
		expect(trip(choices, { auiOptions: {}, schemaOptions }).edits).toEqual([]);
	});

	it('turning an option off takes it off the keys that give it, in the options shown too', () => {
		const auiOptions: AuiOptions = { total: { mask: 'redact', label: 'Sum' } };
		const choices = new ViewChoices();
		choices.set(['orders', 2, total], 'mask', null);
		const { edits, options } = trip(choices, { auiOptions });
		expect(edits).toEqual([
			{ pattern: 'total', option: 'mask', value: undefined }
		]);
		expect(resolveOptions(options, ['orders', 0, total])).toEqual({
			label: 'Sum'
		});
	});

	it('an exact choice holds its own path alone, and back to the options is no edit', () => {
		const choices = new ViewChoices();
		const at = ['blocks', 2, 'rows'];
		choices.set(at, 'view', 'code', { exact: true });
		expect(trip(choices, { auiOptions: {} }).edits).toEqual([
			{ pattern: '$.blocks[2].rows', option: 'view', value: 'code' }
		]);
		choices.set(at, 'view', null, { exact: true });
		expect(trip(choices, { auiOptions: {} }).edits).toEqual([]);
	});

	it('the last choice of an option at a place wins, and forgetting it leaves the options', () => {
		const choices = new ViewChoices();
		choices.set(['orders'], 'groupBy', columnKey('city'));
		choices.set(['orders'], 'groupBy', columnKey('status'));
		expect(choices.chosen(['orders'], 'groupBy')).toBe('status');
		choices.set(['orders'], 'groupBy', undefined);
		expect(choices.chosen(['orders'], 'groupBy')).toBeUndefined();
		expect(trip(choices, { auiOptions: {} }).edits).toEqual([]);
	});

	it('a choice on a key as written (a field name) goes on that key alone, and back is no edit', () => {
		const auiOptions: AuiOptions = { total: { compare: false } };
		const choices = new ViewChoices();
		choices.set([], 'compare', { ignoreCase: true }, { key: 'note' });
		choices.set([], 'compare', null, { key: 'total' });
		const { edits, options } = trip(choices, { auiOptions });
		expect(edits).toEqual([
			{ pattern: 'note', option: 'compare', value: { ignoreCase: true } },
			{ pattern: 'total', option: 'compare', value: undefined }
		]);
		expect(options).toEqual({ note: { compare: { ignoreCase: true } } });
		choices.set([], 'compare', false, { key: 'total' });
		choices.set([], 'compare', null, { key: 'note' });
		expect(trip(choices, { auiOptions }).edits).toEqual([]);
	});

	it('a scoped table’s choices are laid over its options but never written', () => {
		const choices = new ViewChoices();
		const at = ['orders', EACH, total];
		choices.set(at, 'width', 90, { scope: 'grouped' });
		expect(choices.scopedOver('grouped', at, { label: 'Sum' })).toEqual({
			label: 'Sum',
			width: 90
		});
		expect(choices.scopedOver('pivot', at, undefined)).toBeUndefined();
		expect(choices.list).toEqual([]);
	});

	it('forgets the choices the files’ options already make, keeping the rest', () => {
		const choices = new ViewChoices();
		choices.set(['orders'], 'pageSize', 25);
		choices.set(['orders'], 'groupBy', columnKey('city'));
		choices.forgetWritten({ auiOptions: { '$.orders': { pageSize: 25 } } });
		expect(choices.list.map((c) => c.option)).toEqual(['groupBy']);
	});

	it('starts again empty, or with the choices it is given', () => {
		const choices = new ViewChoices();
		choices.set(['orders'], 'pageSize', 25);
		const kept = choices.list;
		choices.reset();
		expect(choices.list).toEqual([]);
		const back = new ViewChoices(kept);
		expect(trip(back, { auiOptions: {} }).edits).toEqual([
			{ pattern: '$.orders', option: 'pageSize', value: 25 }
		]);
	});

	it('keeps how a comparison is looked at, which Save view never writes', () => {
		const choices = new ViewChoices();
		choices.lookAt([], { reversed: true });
		choices.lookAt([], { match: 'position' });
		expect(choices.list).toEqual([]);
		const kept: unknown = JSON.parse(JSON.stringify(choices.kept));
		if (!isKeptChoices(kept)) throw new Error('not read as kept');
		const back = new ViewChoices(kept);
		expect(back.comparisonAt([])).toEqual({
			reversed: true,
			match: 'position'
		});
		expect(back.comparisonAt(['lines'])).toEqual({});
		back.reset();
		expect(back.comparisonAt([])).toEqual({});
	});

	it('reads the list a version before kept, and nothing else', () => {
		expect(isKeptChoices([{ path: [], option: 'sort', value: null }])).toBe(
			true
		);
		for (const v of [
			null,
			'x',
			[1],
			{ choices: 1 },
			{ choices: [], comparisons: ['$'] }
		])
			expect(isKeptChoices(v)).toBe(false);
	});
});
