import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import SidecarProblems from './SidecarProblems.svelte';
import '../render/layout.css';

const shown = () => document.body.textContent ?? '';
const errors = (count: number) =>
	Array.from({ length: count }, (_, i) => `error ${i + 1}`);

describe('the problems in the files beside the data', () => {
	it.each([
		['the aui file', { auiErrors: errors(8), problems: [] }],
		[
			'the files beside the data',
			{ problems: errors(8).map((error) => ({ name: 'aui.json', error })) }
		]
	])(
		'lists the first five errors of %s, and all of them on a click',
		async (_, props) => {
			await render(SidecarProblems, { file: 'aui.json', ...props });
			await expect.poll(shown).toContain('aui.json: error 5');
			expect(shown()).not.toContain('error 6');
			await page.getByRole('button', { name: '…and 3 more' }).click();
			await expect.poll(shown).toContain('aui.json: error 8');
			expect(shown()).not.toContain('more');
		}
	);

	it('names each file beside the data that says something wrong', async () => {
		await render(SidecarProblems, {
			file: 'orders.aui.json',
			auiErrors: [],
			problems: [
				{ name: 'aui.json', error: 'bad key' },
				{ name: 'orders.schema.json', error: 'not JSON' }
			]
		});
		await expect.poll(shown).toContain('aui.json: bad key');
		expect(shown()).toContain('orders.schema.json: not JSON');
	});
});
