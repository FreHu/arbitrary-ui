import { describe, expect, it } from 'vitest';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import { OPTIONS } from '@arbitrary-ui/core/infer/aui-options';
import { stringify } from '@arbitrary-ui/core/infer/json';
import doc from '../../../docs/aui-file.md?raw';

/** Names the options whose bullets write the data their formulas read in code, not values to give. */
const DATA_IN_CODE = new Set(['compute']);

/**
 * Collects, per option, the JSON objects and lists written in code under its bullet in
 * docs/aui-file.md: the bullet's own line and the lines indented under it.
 */
function documentedValues(): { option: string; value: unknown }[] {
	const found: { option: string; value: unknown }[] = [];
	let option: string | undefined;
	for (const line of doc.replaceAll('\r\n', '\n').split('\n')) {
		const bullet = /^- \*\*`(\w+)`\*\*/.exec(line);
		if (bullet)
			option =
				bullet[1] in OPTIONS && !DATA_IN_CODE.has(bullet[1])
					? bullet[1]
					: undefined;
		else if (!/^\s+- /.test(line)) option = undefined;
		if (!option) continue;
		for (const [, code] of line.matchAll(/`([[{][^`]*)`/g)) {
			try {
				found.push({ option, value: JSON.parse(code) });
			} catch {
				// A fragment of syntax, not a value to give.
			}
		}
	}
	return found;
}

describe('docs/aui-file.md', () => {
	it('gives each option only values the reader takes', () => {
		const values = documentedValues();
		expect(values.some((v) => v.option === 'sort')).toBe(true);
		const refused = values
			.map(({ option, value }) => {
				const pattern = OPTIONS[option as keyof typeof OPTIONS].root
					? '$'
					: 'amount';
				const { errors } = readAui(
					stringify({ [pattern]: { [option]: value } })
				);
				return errors.length ? `${option}: ${stringify(value)}` : undefined;
			})
			.filter((v) => v !== undefined);
		expect(refused).toEqual([]);
	});
});
