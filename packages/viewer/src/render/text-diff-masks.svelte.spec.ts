// Masks reach two markdown files compared as text, as everywhere else on the page.
import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { viewerDoc } from '../document/doc-testing';
import Viewer from '../Viewer.svelte';
import './layout.css';

const md = (token: string, cell: string) =>
	`---\ntitle: Keys\ntoken: "${token}"\n---\n# Keys\n\n| name | email |\n| --- | --- |\n| Ann | ${cell} |\n`;

/** Shows a.md and b.md compared, under `aui` laid over the comparison's own options. */
async function compare(aui: object) {
	const files = [
		{ name: 'a.md', text: md('sk_live_aaaaaaaaaaaa', 'ann@old.test') },
		{ name: 'b.md', text: md('sk_live_bbbbbbbbbbbb', 'ann@new.test') }
	];
	const c = combineFiles(files);
	const own = parseAui(c.auiText ?? '{}').auiOptions;
	await render(Viewer, {
		doc: viewerDoc(c.text, {
			auiOptions: { ...own, ...aui }
		})
	});
	await expect.poll(() => document.querySelector('.au-text-diff')).toBeTruthy();
	return () => document.querySelector('.au-text-diff')?.textContent ?? '';
}

it('masks a front matter field and a table cell in each text, by their names', async () => {
	const shown = await compare({
		token: { mask: 'prefix' },
		email: { mask: 'email' }
	});
	await expect.poll(shown).toContain('sk_live_aaa…');
	expect(shown()).toContain('sk_live_bbb…');
	expect(shown()).toContain('a•••@new.test');
	expect(shown()).not.toMatch(/aaaa|bbbb|ann@/);
});

it('shows a pair with nothing masked as written', async () => {
	const shown = await compare({});
	await expect.poll(shown).toContain('sk_live_aaaaaaaaaaaa');
	expect(shown()).toContain('ann@new.test');
});
