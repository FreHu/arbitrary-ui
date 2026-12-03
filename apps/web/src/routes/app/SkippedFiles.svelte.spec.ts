import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import SkippedFiles from './SkippedFiles.svelte';

describe('the files skipped', () => {
	it('say a reason in the reader’s words after the name, the library’s message as its tooltip', async () => {
		const screen = await render(SkippedFiles, {
			files: [
				{
					name: 'cities.parquet',
					error: 'it looks damaged, so it can’t be read.',
					plain: true,
					detail: 'Invalid typed array length: 28'
				},
				{ name: 'notes.json', error: 'Unexpected token' }
			],
			ondismiss: () => {}
		});
		const [damaged, broken] = screen.container.querySelectorAll('.skipped');
		expect(damaged.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'Skipped cities.parquet: it looks damaged, so it can’t be read.'
		);
		expect((damaged as HTMLElement).dataset.tooltip).toBe(
			t('app.skippedFileDetail', { detail: 'Invalid typed array length: 28' })
		);
		// A library's own message stays in brackets, as before.
		expect(broken.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			"Skipped notes.json: couldn't read it (Unexpected token)."
		);
	});
});
