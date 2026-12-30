// Checks what a changed cell of a comparison shows as its value from before, when that value is a list.
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { parseJson } from '@arbitrary-ui/core/infer/json';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

/** Finds the cell of column `key` in the row whose text holds `id`. */
const cell = (id: string, key: string) =>
	[...document.querySelectorAll('.au-diff-view tbody tr')]
		.find((tr) => tr.textContent?.includes(id))
		?.querySelector(`.au-td[data-key="${key}"]`);
const was = (id: string, key: string) =>
	cell(id, key)?.querySelector('.au-was')?.textContent?.trim();

/** Renders the comparison of two files, the old one first, with `options` added to the document's. */
async function compare(
	files: { name: string; text: string }[],
	options: Record<string, unknown> = {}
) {
	const c = combineFiles(files, { inOrder: true });
	const aui = { ...JSON.parse(c.auiText ?? '{}'), ...options };
	await render(Preview, {
		value: parseJson(c.text),
		auiOptions: parseAui(JSON.stringify(aui)).auiOptions
	});
}

describe('a changed list cell shows what it held before', () => {
	it('a CSV column read as lists by "separator"', async () => {
		await compare([
			{ name: 'orders.aui.json', text: '{ "Tags": { "separator": ";" } }' },
			{
				name: 'orders.old.csv',
				text: 'Order,Tags,Total\n#1215,repeat,10\n#1216,gift;priority,5\n'
			},
			{
				name: 'orders.new.csv',
				text: 'Order,Tags,Total\n#1215,repeat;vip,10\n#1216,gift,6\n'
			}
		]);
		await expect.poll(() => was('#1215', 'Tags')).toBeDefined();
		expect(was('#1215', 'Tags')).toBe('repeat');
		expect(was('#1216', 'Tags')).toBe('gift, priority');
		// A plain number beside it, as the reference for what "as shown" means.
		expect(was('#1216', 'Total')).toBe('5');
	});

	it('a JSON array of strings', async () => {
		await compare([
			{
				name: 'users.old.json',
				text: '[{ "id": "u1", "roles": ["admin"] }, { "id": "u2", "roles": ["a", "b"] }]'
			},
			{
				name: 'users.new.json',
				text: '[{ "id": "u1", "roles": ["admin", "owner"] }, { "id": "u2", "roles": ["b"] }]'
			}
		]);
		await expect.poll(() => was('u1', 'roles')).toBeDefined();
		expect(was('u1', 'roles')).toBe('admin');
		expect(was('u2', 'roles')).toBe('a, b');
	});
});
