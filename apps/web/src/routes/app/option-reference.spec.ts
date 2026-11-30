import { describe, expect, it } from 'vitest';
import { markedValue } from './option-reference';

const entry = {
	markdownDescription: 'Values:\n\n- `"code"`: as written.\n- `"table"`: rows.'
};

describe('the value marked in an option', () => {
	it('puts the line of the value the cursor is on in bold', () => {
		expect(markedValue(entry, 'code').markdownDescription).toBe(
			'Values:\n\n- **`"code"`**: as written.\n- `"table"`: rows.'
		);
	});

	it('marks a value that is not a string by how JSON writes it', () => {
		const flags = { markdownDescription: '- `true`: on.\n- `false`: off.' };
		expect(markedValue(flags, false).markdownDescription).toBe(
			'- `true`: on.\n- **`false`**: off.'
		);
	});

	it('leaves the option as it is when the cursor is on no value or one it does not list', () => {
		expect(markedValue(entry, undefined)).toBe(entry);
		expect(markedValue(entry, 'chart')).toBe(entry);
		const bare = {};
		expect(markedValue(bare, 'code')).toBe(bare);
	});
});
