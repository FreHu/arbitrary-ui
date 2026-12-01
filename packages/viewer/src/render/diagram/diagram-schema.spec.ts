import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { structureOf } from '@arbitrary-ui/core/infer/structure';
import { schemaAt } from '@arbitrary-ui/core/infer/schema/schema-walk';
import { matchVariants } from '@arbitrary-ui/core/infer/schema/variants';
import type { RenderSettings } from '../context';
import {
	formsByShape,
	formsNote,
	requiredGap,
	schemaNote,
	unusedForms
} from './diagram-schema';
import { orders, ordersSchema } from './diagram-schema-testing';
import { indexVariants } from '../schema-index';
import { firstShapes, layOut, type Box } from './structure-layout';

const schema = JSON.parse(ordersSchema);
const s = {
	auiOptions: {},
	format: { locale: 'en-US', timeZone: 'UTC' }
} as Partial<RenderSettings> as RenderSettings;
const n = (x: number) => String(x);
const structure = structureOf(orders);
const schemaPlace = schemaAt(schema);
const boxes = layOut(structure, firstShapes(structure));
const orderBox = boxes.find((b) => b.key === undefined)!;
const paymentBox = boxes.find((b) => b.key === 'payment')!;
const rowOf = (box: Box, key: string) => box.rows.find((r) => r.key === key)!;
const forms = formsByShape(
	structure,
	indexVariants(matchVariants(orders, schema)),
	s
);

describe('the schema laid over the diagram', () => {
	describe('forms of a oneOf', () => {
		it('names each form the schema offers at a box, and marks those the data takes', () => {
			const k = forms.get(paymentBox.shape)!;
			expect(k.names).toEqual(['Card', 'Bank transfer', 'PayPal']);
			expect(k.fields).toEqual([
				['method', 'last4'],
				['method', 'iban'],
				['method', 'email']
			]);
			expect([...k.used]).toEqual([0, 1]);
			expect(forms.get(orderBox.shape)).toBeUndefined();
		});

		it('lists the forms no value takes, with their fields', () => {
			expect(unusedForms(forms, paymentBox.shape)).toEqual([
				{ name: 'PayPal', fields: ['method', 'email'] }
			]);
			expect(unusedForms(forms, orderBox.shape)).toEqual([]);
		});

		it('says how many forms are taken, and which are not', () => {
			const note = formsNote(forms.get(paymentBox.shape), n)!;
			expect(note.text).toBe(
				t('structure.kinds', { count: 3, n: '3', used: '2' })
			);
			expect(note.tip).toBe(
				t('structure.kindsTitle', {
					used: 'Card, Bank transfer',
					unused: 'PayPal'
				})
			);
		});

		it('says so when every form is taken, and says nothing where the box has no forms', () => {
			const all = formsByShape(
				structure,
				indexVariants(matchVariants(orders, schema)),
				s
			);
			all.get(paymentBox.shape)!.used.add(2);
			expect(formsNote(all.get(paymentBox.shape), n)!.tip).toBe(
				t('structure.kindsAllTitle', {
					used: 'Card, Bank transfer, PayPal'
				})
			);
			expect(formsNote(undefined, n)).toBeUndefined();
		});

		it('finds no forms without a check', () => {
			expect(formsByShape(structure, undefined, s).size).toBe(0);
		});
	});

	describe('a note on a row', () => {
		const note = (box: Box, key: string) =>
			schemaNote(schemaPlace, boxes, box, rowOf(box, key), n);

		it('counts how many of the allowed values the data holds, naming the unused', () => {
			expect(note(orderBox, 'status')).toEqual({
				text: t('structure.allowedUsed', { count: 5, n: '5', used: '2' }),
				tip: t('structure.allowedTitle', {
					allowed: 'pending, paid, shipped, delivered, refunded',
					unused: 'pending, delivered, refunded'
				})
			});
		});

		it('reads the values a oneOf allows at a field of one of its forms', () => {
			expect(note(paymentBox, 'method')?.text).toBe(
				t('structure.allowedUsed', { count: 3, n: '3', used: '2' })
			);
		});

		it('gives the allowed range against the data range, an open end as an ellipsis', () => {
			expect(note(orderBox, 'amount')).toEqual({
				text: t('structure.allowedRange', { min: '0', max: '10000' }),
				tip: t('structure.rangeTitle', {
					min: '0',
					max: '10000',
					from: '-5',
					to: '49.9'
				})
			});
		});

		it('warns of a field the schema does not name where it allows no others', () => {
			expect(note(orderBox, 'giftNote')).toEqual({
				text: t('structure.unnamed'),
				tip: t('structure.unnamedTitle'),
				warn: true
			});
		});

		it('says nothing of a field the schema leaves open, or without a schema', () => {
			expect(note(orderBox, 'id')).toBeUndefined();
			expect(
				schemaNote(undefined, boxes, orderBox, rowOf(orderBox, 'status'), n)
			).toBeUndefined();
		});

		it('says nothing of a row the data lacks', () => {
			const absent = { ...rowOf(orderBox, 'status'), absent: true };
			expect(
				schemaNote(schemaPlace, boxes, orderBox, absent, n)
			).toBeUndefined();
		});
	});

	describe('the required field some objects lack', () => {
		const gap = (box: Box, key: string) =>
			requiredGap(schemaPlace, boxes, box, rowOf(box, key), n);

		it('counts the objects without a field the schema requires', () => {
			expect(gap(orderBox, 'currency')).toBe(
				t('structure.requiredMissing', { count: 1, n: '1' })
			);
		});

		it('says nothing where every object has it, or the field is optional', () => {
			expect(gap(orderBox, 'status')).toBeUndefined();
			expect(gap(orderBox, 'giftNote')).toBeUndefined();
			expect(
				requiredGap(undefined, boxes, orderBox, rowOf(orderBox, 'currency'), n)
			).toBeUndefined();
		});
	});
});
