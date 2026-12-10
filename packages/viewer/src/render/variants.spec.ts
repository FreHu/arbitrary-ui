import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import type { Branch } from '@arbitrary-ui/core/infer/schema/variants';
import type { RenderSettings } from './context';
import type { VariantAt } from './schema-index';
import { branchNames, openBranch } from './variants';

const path = ['method'];

/** Names `branches` at `$.method` under the options `raw` writes. */
function names(branches: Branch[], raw = '{}', schemaOptions?: AuiOptions) {
	const { auiOptions, errors } = parseAui(raw);
	expect(errors).toEqual([]);
	const s = {
		auiOptions,
		schemaOptions,
		format: { locale: 'en-US', timeZone: 'UTC' }
	} as Partial<RenderSettings> as RenderSettings;
	return branchNames(s, path, branches);
}

const branch = (b: Partial<Branch>): Branch => ({ fields: [], ...b });

describe('branchNames', () => {
	it('names a branch by its title, its tag, or the definition it refers to', () => {
		expect(
			names([
				branch({ title: 'Card', tag: { key: 'type', value: 'card' } }),
				branch({ tag: { key: 'type', value: 'bank_transfer' } }),
				branch({ ref: 'PayPal' })
			])
		).toEqual(['Card', 'Bank Transfer', 'Pay Pal']);
	});

	it("names a tag's value as the options name that field's values", () => {
		expect(
			names(
				[
					branch({ tag: { key: 'type', value: 'card' } }),
					branch({ tag: { key: 'type', value: 'bank_transfer' } })
				],
				JSON.stringify({
					'$.method.type': { values: { card: 'Payment card' } }
				})
			)
		).toEqual(['Payment card', 'Bank Transfer']);
	});

	it('names two tags the options word alike each with its value', () => {
		expect(
			names(
				[
					branch({ tag: { key: 'type', value: 'card' } }),
					branch({ tag: { key: 'type', value: 'debit' } })
				],
				JSON.stringify({
					'$.method.type': { values: { card: 'Card', debit: 'Card' } }
				})
			)
		).toEqual(['Card · card', 'Card · debit']);
	});

	it('names a branch by a field no other branch has, labeled as the options label it', () => {
		expect(
			names(
				[
					branch({ fields: ['amount', 'iban'] }),
					branch({ fields: ['amount', 'email'] })
				],
				JSON.stringify({ '$.method.iban': { label: 'Bank account' } })
			)
		).toEqual(['Bank account', 'Email']);
	});

	it('names a branch with nothing of its own by its position, from 1', () => {
		expect(
			names([branch({ fields: ['a'] }), branch({ fields: ['a'] })])
		).toEqual([t('variants.form', { n: 1 }), t('variants.form', { n: 2 })]);
	});
});

describe('openBranch', () => {
	const at = (matched: number[]) =>
		({ matched }) as Partial<VariantAt> as VariantAt;

	it('opens the one branch the value matches, and none when it matches none or several', () => {
		expect(openBranch(at([2]))).toBe(2);
		expect(openBranch(at([]))).toBeUndefined();
		expect(openBranch(at([0, 1]))).toBeUndefined();
	});
});
