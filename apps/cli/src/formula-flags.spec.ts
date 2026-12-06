import { describe, expect, it } from 'vitest';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import { withFormulaFlags } from './formula-flags';

describe('withFormulaFlags', () => {
	it('leaves the options as they are without --compute', () => {
		expect(withFormulaFlags('{"a":1}', undefined)).toBe('{"a":1}');
		expect(withFormulaFlags(undefined, [])).toBeUndefined();
	});

	it('adds each --compute to the table at $, over the options’ own formulas', () => {
		const text = withFormulaFlags(
			'{"$":{"compute":{"total":"price","keep":"1"},"pageSize":10}}',
			['total=price * qty', 'with VAT=round(total * 1.21, 2)']
		);
		expect(parseJson(text!)).toEqual({
			$: {
				compute: {
					total: 'price * qty',
					keep: '1',
					'with VAT': 'round(total * 1.21, 2)'
				},
				pageSize: 10
			}
		});
	});

	it('keeps an = inside the formula, and refuses a flag without a name', () => {
		expect(
			parseJson(withFormulaFlags(undefined, ["paid=status == 'paid'"])!)
		).toEqual({ $: { compute: { paid: "status == 'paid'" } } });
		expect(() => withFormulaFlags(undefined, ['price*qty'])).toThrow(
			/name=formula/
		);
	});
});
