import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import SkippedFiles from './SkippedFiles.svelte';

describe('the files skipped', () => {
	it('say each file’s name, then the library’s message in brackets', async () => {
		const screen = await render(SkippedFiles, {
			files: [{ name: 'notes.json', error: 'Unexpected token' }],
			ondismiss: () => {}
		});
		const [broken] = screen.container.querySelectorAll('.skipped');
		expect(broken.textContent?.replace(/\s+/g, ' ').trim()).toBe(
			"Skipped notes.json: couldn't read it (Unexpected token)."
		);
		expect(broken.querySelector('strong')?.textContent).toBe('notes.json');
	});
});
