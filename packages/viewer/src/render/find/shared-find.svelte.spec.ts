import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { flushSync } from 'svelte';
import { DocumentFind } from './document-find.svelte';
import Outline from '../diagram/Outline.svelte';
import DocumentStructure from '../diagram/DocumentStructure.svelte';
import '../layout.css';

const value = {
	team: [
		{ name: 'Ana', city: 'Brno' },
		{ name: 'Žofie', city: 'Košice' },
		{ name: 'Petr', city: 'Brno' }
	]
};

let stop: (() => void) | undefined;
afterEach(() => stop?.());

describe('a find shared by the outline and the structure', () => {
	it('shows no box of their own; both mark its matches and follow the one gone to', async () => {
		let find!: DocumentFind;
		stop = $effect.root(() => {
			find = new DocumentFind();
		});
		find.setDocument(value);
		await render(Outline, { value, find });
		await render(DocumentStructure, { value, find });
		expect(document.querySelector('.au-outline-search')).toBeNull();
		expect(document.querySelector('.au-structure-search')).toBeNull();

		find.query = 'brno';
		flushSync();
		// The worker starts on the first search: slow under a full run's load.
		await expect.poll(() => find.found?.total).toBe(2);
		// The first match comes into view in both.
		await expect
			.poll(() => document.querySelector('.au-outline-current')?.textContent)
			.toContain('Brno');
		await expect
			.poll(() => document.querySelector('.au-structure-current')?.textContent)
			.toContain('city');
		// The structure draws both on one row, and counts them there.
		expect(
			document.querySelector('.au-structure-current .au-structure-hits')
				?.textContent
		).toContain('2');

		find.step(1);
		flushSync();
		expect(find.status()).toBe('2 of 2');
		await expect
			.poll(() => document.querySelectorAll('.au-outline-current').length)
			.toBe(1);
	});
});
