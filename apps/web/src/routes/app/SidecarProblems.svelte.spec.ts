import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SidecarProblems from './SidecarProblems.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

const shown = () => document.body.textContent ?? '';

describe('the problems in the files beside the data', () => {
	it('lists the first five option errors and counts the rest', async () => {
		await render(SidecarProblems, {
			auiErrors: Array.from({ length: 7 }, (_, i) => `error ${i + 1}`),
			labels: { errors: [] },
			problems: []
		});
		await expect.poll(shown).toContain('error 5');
		expect(shown()).not.toContain('error 6');
		expect(shown()).toContain('…and 2 more');
	});

	it("names the edited labels file's language, and each other file", async () => {
		await render(SidecarProblems, {
			auiErrors: [],
			labels: { errors: ['bad key'], lang: 'cs' },
			problems: [{ name: 'orders.schema.json', error: 'not JSON' }]
		});
		await expect.poll(shown).toContain('Labels (cs): bad key');
		expect(shown()).toContain('orders.schema.json: not JSON');
	});
});
