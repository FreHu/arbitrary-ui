import { describe, expect, it } from 'vitest';
import type { Renamed } from './aui-rename';
import { columnRenamed } from './column-renamed';
import { followed, NamesGiven } from './waiting-renames';
import { parseResponse } from './wire';

const csv = (head: string) => `${head}\n1,2\n3,4\n`;
const rename = (from: string, to: string) =>
	columnRenamed(parseResponse(csv('id,n'), 'a.csv').value, [], from, to);

/** Has the columns renamed one after another, and gives what waits for data headed `head`. */
function given(...renames: [from: string, to: string][]) {
	const names = new NamesGiven();
	for (const [from, to] of renames) names.add(rename(from, to));
	const waits = (head: string) =>
		names
			.waitingIn(csv(head), 'a.csv', undefined)
			.map((r) => `${r.from} → ${r.to}${r.keepOld ? ', both' : ''}`);
	return { names, waits };
}

describe('NamesGiven', () => {
	it('goes by the name the text has, however it came to it', () => {
		const { waits } = given(['email', 'mail']);
		expect(waits('mail,n')).toEqual(['email → mail']);
		expect(waits('email,n')).toEqual([]);
		expect(waits('other,n')).toEqual([]);
	});

	it('follows a column through several names, and back to one of them', () => {
		const { waits } = given(['email', 'mail'], ['mail', 'post']);
		expect(waits('post,n')).toEqual(['email → post']);
		expect(waits('mail,n')).toEqual(['email → mail']);
		expect(waits('email,n')).toEqual([]);
	});

	it('goes back with the text once the aui file has the new name', () => {
		const { names, waits } = given(['email', 'mail']);
		names.savedIn(csv('mail,n'), 'a.csv', undefined);
		expect(waits('mail,n')).toEqual([]);
		expect(waits('email,n')).toEqual(['mail → email']);
		names.add(rename('mail', 'email'));
		expect(waits('email,n')).toEqual(['mail → email']);
		names.savedIn(csv('email,n'), 'a.csv', undefined);
		expect(waits('mail,n')).toEqual(['email → mail']);
	});

	it('keeps the old name beside the new where the data has both', () => {
		const { names, waits } = given(['email', 'mail']);
		expect(waits('mail,email')).toEqual(['email → mail, both']);
		const { text, renames } = followed(
			'{"email":{"mask":"redact"}}',
			names.waitingIn(csv('mail,email'), 'a.csv', undefined)
		);
		expect(JSON.parse(text)).toEqual({
			mail: { mask: 'redact' },
			email: { mask: 'redact' }
		});
		expect(renames[0].kept).toBe(true);
	});

	it('loses no mask where two columns swap their names', () => {
		const { names } = given(['a', 'x'], ['b', 'a'], ['x', 'b']);
		for (const key of ['a', '$[].a']) {
			const aui = JSON.stringify({ [key]: { mask: 'redact' } });
			const { text } = followed(
				aui,
				names.waitingIn(csv('b,a'), 'a.csv', undefined)
			);
			expect(text).toContain(key === 'a' ? '"b"' : '$[].b');
		}
	});

	it('finds a block by its name', () => {
		const md = (name: string) => `\`\`\`csv #${name}\na\n1\n\`\`\`\n`;
		const names = new NamesGiven();
		const r: Renamed = { kind: 'block', from: 'sales', to: 'orders' };
		names.add(r);
		expect(names.waitingIn(md('orders'), 'a.md', undefined)).toEqual([r]);
		expect(names.waitingIn(md('sales'), 'a.md', undefined)).toEqual([]);
	});
});
