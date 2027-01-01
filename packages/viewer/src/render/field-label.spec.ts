import { describe, expect, it } from 'vitest';
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { pivotShape } from '@arbitrary-ui/core/infer/shape';
import { fieldLabel, fieldLabels, nearestLabel } from './field-label';
import { pivotLabels } from './table/comparison-labels';

const under = (auiOptions: AuiOptions, keys?: 'names') => ({
	auiOptions,
	format: { keys }
});

describe('a field’s heading', () => {
	it('is its label, else its key as words, or the key as written', () => {
		const at: Path = ['orders', 0, 'orderNumber'];
		const named = { orderNumber: { label: 'Order #' } };
		expect(fieldLabel(under({}), at, undefined)).toBe('Order Number');
		expect(fieldLabel(under(named), at, undefined)).toBe('Order #');
		expect(fieldLabel(under(named, 'names'), at, undefined)).toBe(
			'orderNumber'
		);
	});

	it('keeps a prefix only where a field beside it has the same name', () => {
		const labels = fieldLabels(under({}), ['g:price', 's:price', 'g:id']);
		expect(['g:price', 's:price', 'g:id'].map((k) => labels([k]))).toEqual([
			'G Price',
			'S Price',
			'ID'
		]);
	});

	it('reads an object’s names once, however many of its fields are asked for', () => {
		let read = 0;
		const fields = Object.fromEntries(
			Array.from({ length: 50 }, (_, i) => [`k${i}`, i])
		);
		const holder = new Proxy(fields, {
			ownKeys(target) {
				read++;
				return Reflect.ownKeys(target);
			}
		});
		const s = { ...under({}), root: { holder } };
		for (const k of Object.keys(fields)) {
			fieldLabel(s, ['holder', k], holder);
			nearestLabel(s, ['holder', k]);
		}
		expect(read).toBe(1);
	});

	it('of a value in a list is that of the field that holds the list', () => {
		const s = { ...under({ qty: { label: 'Pieces' } }), root: undefined };
		expect(nearestLabel(s, ['qty', 2, 0])).toBe('Pieces');
		expect(nearestLabel(s, [0])).toBeUndefined();
		// A markdown file's own steps name nothing.
		expect(nearestLabel(s, ['blocks', 1, 'rows'])).toBeUndefined();
	});
});

describe('a field’s heading in values side by side', () => {
	const value = {
		old: { order: { qty: 1, name: 'x' }, customer: { name: 'Ann' } },
		new: { order: { qty: 2, name: 'y' }, customer: { name: 'Bob' } }
	};
	const labels = (auiOptions: AuiOptions) =>
		pivotLabels(
			under(auiOptions),
			[],
			value,
			pivotShape(value) as Extract<
				ReturnType<typeof pivotShape>,
				{ kind: 'table' }
			>
		);

	it('is the one either side gives it', () => {
		const at = labels({ '$.new.order.qty': { label: 'Pieces' } });
		expect(at.lineLabel('order.qty')).toBe('Pieces');
		expect(at.nameLabel('qty')).toBe('Pieces');
		expect(at.lineLabel('order.qty', 1)).toBe('Order');
	});

	it('goes by the name alone where its places are headed apart', () => {
		const at = labels({ '$.*.customer.name': { label: 'Buyer' } });
		expect(at.lineLabel('customer.name')).toBe('Buyer');
		expect(at.lineLabel('order.name')).toBe('Name');
		expect(at.nameLabel('name')).toBe('Name');
		expect(labels({ name: { label: 'Called' } }).nameLabel('name')).toBe(
			'Called'
		);
	});
});
