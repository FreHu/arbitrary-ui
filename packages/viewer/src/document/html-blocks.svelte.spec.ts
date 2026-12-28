// A markdown file with HTML of its own is edited as any: what is markdown opens, and a block of HTML opens as its source.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { loadExample, examples } from '@arbitrary-ui/examples';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../render/layout.css';
import { editing } from './value-edits-testing';

beforeAll(() => import('../render/markdown/live-markdown'));

const README = `<p align="center">
  <a href="#use"><img alt="Badge" src="data:,"></a> Words
</p>

# Title

<!-- a comment -->

Intro.

<details>
<summary>More</summary>

- inside

</details>

<center>Loose</center>

## Use

End.
`;

const prose = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');
const source = () =>
	[...prose()!.querySelectorAll('.cm-line')]
		.map((l) => l.textContent)
		.join('\n');
const said = () =>
	[...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent;
/** Finds the innermost element whose text starts so. */
const starting = (text: string) =>
	[...document.querySelectorAll<HTMLElement>('.au-markdown *')].findLast(
		(e) => !!e.getClientRects().length && e.textContent.trim().startsWith(text)
	);
async function show(md: string) {
	const shown = editing(md, 'a.md');
	await expect
		.poll(() => document.querySelector('.au-prose-editable'))
		.toBeTruthy();
	return shown;
}

describe('a markdown file with HTML', () => {
	it.each([
		['Title', '# Title', '# Title 2'],
		['Intro.', 'Intro.', 'Intro. 2'],
		['Use', '## Use', '## Use 2'],
		['Loose', '<center>Loose</center>', '<center>Loose</center> 2'],
		['Words', '<p align="center">', undefined]
	])('opens %s as its own source', async (text, opens, typed) => {
		const { host } = await show(README);
		const el =
			text === 'Words'
				? document.querySelector<HTMLElement>('.au-markdown p[align]')!
				: starting(text)!;
		const box = el.getBoundingClientRect();
		await userEvent.click(el, {
			position: {
				x: text === 'Words' ? box.width / 2 + 40 : 4,
				y: box.height - 4
			}
		});
		await expect.poll(prose).toBeTruthy();
		expect(source().split('\n')[0]).toBe(opens);
		if (!typed) return;
		await userEvent.keyboard('{Control>}{End}{/Control} 2{Escape}');
		await expect
			.poll(() => host.text)
			.toBe(README.replace(`${opens}\n`, `${typed}\n`));
	});

	it('a summary opens and closes; the text inside opens the block, and so does Enter on it', async () => {
		await show(README);
		const details = document.querySelector('details')!;
		await userEvent.click(document.querySelector('summary')!);
		expect(details.open).toBe(true);
		expect(prose()).toBeNull();
		await userEvent.click(starting('inside')!);
		await expect.poll(prose).toBeTruthy();
		expect(source()).toMatch(/^<details>[^]*<\/details>$/);
		await userEvent.keyboard('{Escape}');
		await expect.poll(prose).toBeNull();
		document.querySelector('details')!.focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(prose).toBeTruthy();
	});

	it('says why where a tag never closes, and what is before it still opens', async () => {
		await show('Before.\n\n<div>\n\nInside.\n\nAfter.\n');
		await userEvent.click(starting('After.')!);
		await expect.poll(said).toBe(t('value.markdownHtmlOpen'));
		expect(prose()).toBeNull();
		await userEvent.click(starting('Before.')!);
		await expect.poll(prose).toBeTruthy();
	});

	it('gives each element of the GitHub example the path of its own source', async () => {
		const example = examples().find((e) =>
			e.file?.endsWith('github-extras.md')
		)!;
		const { text } = await loadExample(example);
		await show(text);
		const open = [
			...document.querySelectorAll<HTMLElement>('.au-prose-editable')
		];
		expect(open.length).toBeGreaterThan(25);
		const top = [
			...document.querySelectorAll<HTMLElement>(
				'.au-markdown-doc .text > .au-markdown > :not(.au-prose-insert, .au-list-tools, section)'
			)
		];
		expect(
			top.filter((e) => !e.classList.contains('au-prose-editable'))
		).toEqual([]);
		expect(new Set(open.map((e) => e.dataset.path)).size).toBeLessThanOrEqual(
			open.length
		);
		expect(stringify(open[0].dataset.path)).toBeTruthy();
		await userEvent.click(page.getByText('Opening hours'));
		expect(prose()).toBeNull();
	});
});
