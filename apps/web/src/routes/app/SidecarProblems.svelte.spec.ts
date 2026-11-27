import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SidecarProblems from './SidecarProblems.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const shown = () => document.body.textContent ?? '';

describe('the problems in the files beside the data', () => {
	it('lists the first five errors of the aui file, by its name, and counts the rest', async () => {
		await render(SidecarProblems, {
			file: 'orders.aui.json',
			auiErrors: Array.from({ length: 7 }, (_, i) => `error ${i + 1}`),
			problems: []
		});
		await expect.poll(shown).toContain('orders.aui.json: error 5');
		expect(shown()).not.toContain('error 6');
		expect(shown()).toContain('…and 2 more');
	});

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
