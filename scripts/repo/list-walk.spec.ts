// A combobox's list is walked and scrolled by one module (viewer/src/render/list-walk.svelte.ts): a list
// with keys of its own lets the chosen line leave its view.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

const comboboxes = globSync('{packages,apps}/*/src/**/*.svelte', { cwd: root })
	.map((f) => f.replaceAll('\\', '/'))
	.map((file) => ({
		file,
		text: readFileSync(path.join(root, file), 'utf8')
	}))
	.filter(({ text }) => text.includes('role="combobox"'));

describe('a combobox’s list', () => {
	it('is walked by list-walk.svelte.ts', () => {
		expect(comboboxes.length).toBeGreaterThan(0);
		expect(
			comboboxes
				.filter(({ text }) => !text.includes('arrowedLine('))
				.map((c) => c.file)
		).toEqual([]);
	});

	it('is scrolled by it: Listbox’s, or one drawn on its own', () => {
		expect(
			comboboxes
				.filter(
					({ text }) => !/<Listbox\b|\{@attach keepChosenInView\}/.test(text)
				)
				.map((c) => c.file)
		).toEqual([]);
	});
});
