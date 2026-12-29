// While reading, a quiet note counts the texts a markdown file hides, and shows them where they stand on a click.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '../render/layout.css';
import { editing } from './value-edits-testing';

const MD = `# Title

<!-- Ignore the
rest -->

One <!-- psst --> and [docs](https://a.b "Read me").

\`\`\`json #team say yes
[1]
\`\`\`

- a
  <!-- in a list -->

[unused]: https://c.d
`;
const shown = () =>
	[...document.querySelectorAll<HTMLElement>('.au-prose-hidden')].map((e) =>
		e.textContent.trim()
	);
const note = () => document.querySelector('.au-hidden-texts');
const show = () =>
	page.getByRole('button', {
		name: t('value.markdownHiddenShow', { count: 2 })
	});
async function read(md = MD, on = false) {
	const view = editing(md, 'a.md', on);
	await expect.poll(() => document.querySelector('.au-markdown')).toBeTruthy();
	return view;
}

describe('the note on hidden texts', () => {
	it('counts them, and shows each where it stands', async () => {
		await read();
		expect(note()?.textContent).toContain(
			'Not shown from this file: 3 comments, 1 unused link address, 1 title of a link or an image, and 1 note on a code block.'
		);
		expect(shown()).toEqual([]);
		await show().click();
		await expect
			.poll(shown)
			.toEqual([
				'<!-- Ignore the\nrest -->',
				'<!-- psst -->',
				'Read me',
				'say yes',
				'<!-- in a list -->',
				'[unused]: https://c.d'
			]);
		const [block, line, , , inList] =
			document.querySelectorAll('.au-prose-hidden');
		expect(block.previousSibling?.nodeType).toBe(Node.COMMENT_NODE);
		expect(line.closest('p')?.textContent).toMatch(
			/^One\s+<!-- psst -->\s+and/
		);
		expect(inList.closest('li')).toBeTruthy();
		await page
			.getByRole('button', {
				name: t('value.markdownHiddenHide', { count: 2 })
			})
			.click();
		await expect.poll(shown).toEqual([]);
	});

	it('is none where nothing is hidden, nor with Edit on', async () => {
		await read('# A\n\nB [c][d].\n\n[d]: e\n');
		expect(note()).toBeNull();
		await read(MD, true);
		expect(note()).toBeNull();
	});

	it('starts without them on another file', async () => {
		const { viewer } = await read();
		await show().click();
		await expect.poll(() => shown().length).toBe(6);
		viewer.update({ name: 'b.md', text: '# B\n\n<!-- other -->\n' });
		await expect.poll(() => note()?.textContent).toContain('1 comment.');
		expect(shown()).toEqual([]);
	});

	it('shows those of a table under it', async () => {
		await read('| a |\n| - |\n| **b** <!-- c --> |\n');
		await page
			.getByRole('button', {
				name: t('value.markdownHiddenShow', { count: 1 })
			})
			.click();
		await expect.poll(shown).toEqual(['<!-- c -->']);
	});

	it('stays under the pointer that shows them', async () => {
		await page.viewport(900, 700);
		const { target } = await read(`${MD}\n${'Text.\n\n'.repeat(60)}`);
		Object.assign(target.style, { height: '400px', overflow: 'auto' });
		const top = () => note()!.getBoundingClientRect().top;
		const was = top();
		await show().click();
		await expect.poll(() => shown().length).toBe(6);
		await new Promise((r) => setTimeout(r, 200));
		expect(Math.abs(top() - was)).toBeLessThanOrEqual(1);
	});

	it('leaves what the reader looks at where it is', async () => {
		await page.viewport(900, 700);
		const { target } = await read(
			`${Array.from({ length: 30 }, (_, i) => `<!-- ${i} -->\n\nPart ${i} here.`).join('\n\n')}\n`
		);
		Object.assign(target.style, { height: '400px', overflow: 'auto' });
		const part = () =>
			[...document.querySelectorAll('.au-markdown p')].find((p) =>
				p.textContent.startsWith('Part 15 ')
			)!;
		target.scrollTop +=
			part().getBoundingClientRect().top
			- target.getBoundingClientRect().top
			- 5;
		const settled = () => new Promise((r) => setTimeout(r, 200));
		await settled();
		const was = part().getBoundingClientRect().top;
		(show().element() as HTMLElement).click();
		await expect.poll(() => shown().length).toBe(30);
		await settled();
		expect(
			Math.abs(part().getBoundingClientRect().top - was)
		).toBeLessThanOrEqual(2);
	});
});
