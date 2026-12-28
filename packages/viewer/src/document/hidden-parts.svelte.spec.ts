// With Edit on, what the page draws nothing for stands there as a line, and opens as any other part.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { openProse as prose, openSource as source } from './prose-testing';
import { editing } from './value-edits-testing';

const MD = `<!-- TODO: count again
over two lines -->

# Title

One[^1] and [docs][docs].

[//]: # (note)

Two.

[^1]: Used.

[^2]: Never used.

<script>x()</script>

End.

[docs]: https://a.b "Docs"
[unused]: https://c.d
`;

const lines = () => [
	...document.querySelectorAll<HTMLElement>('.au-prose-hidden')
];

async function show(md = MD, on = true) {
	const shown = editing(md, 'a.md', on);
	await expect
		.poll(() => document.querySelector('.au-markdown p'))
		.toBeTruthy();
	if (on) await expect.poll(lines).not.toEqual([]);
	return shown;
}

describe('what the page draws nothing for', () => {
	it('stands in its place, one line for each group, named for a screen reader', async () => {
		await show();
		expect(lines().map((l) => [l.ariaLabel, l.textContent])).toEqual([
			[t('value.markdownHiddenComment'), '<!-- TODO: count again …'],
			[t('value.markdownHiddenComment'), '[//]: # (note)'],
			[t('value.markdownHiddenFootnote'), '[^1]: Used. …'],
			[t('value.markdownHiddenHtml'), '<script>x()</script>'],
			[t('value.markdownHiddenLinks'), '[docs]: https://a.b "Docs" …']
		]);
		const [first, second] = lines();
		expect(first.nextElementSibling?.nextElementSibling?.tagName).toBe('H1');
		expect(
			second.previousElementSibling?.previousElementSibling?.textContent
		).toMatch(/^One/);
		const { height } = first.getBoundingClientRect();
		expect(height).toBeLessThan(30);
	});

	it('shows only while Edit is on', async () => {
		const { viewer } = await show(MD, false);
		expect(lines()).toEqual([]);
		viewer.update({ editing: true });
		await expect.poll(() => lines().length).toBe(5);
		viewer.update({ editing: false });
		await expect.poll(lines).toEqual([]);
	});

	it('opens as its whole source, by a click or Enter, and is written', async () => {
		const { host } = await show();
		await userEvent.click(lines()[0]);
		await expect.poll(prose).toBeTruthy();
		expect(source()).toBe('<!-- TODO: count again\nover two lines -->');
		await userEvent.keyboard(
			'{Control>}{End}{/Control}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}!{Escape}'
		);
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('lines -->', 'lines! -->'));
		await expect.poll(() => lines().length).toBe(5);
		lines()[4].focus();
		await userEvent.keyboard('{Enter}');
		await expect.poll(prose).toBeTruthy();
		expect(source()).toBe('[docs]: https://a.b "Docs"\n[unused]: https://c.d');
	});

	it('goes once emptied, and takes a new part after it', async () => {
		const { host } = await show();
		await userEvent.click(lines()[1]);
		await expect.poll(prose).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}{Delete}{Escape}');
		await expect
			.poll(() => host.text)
			.toBe(MD.replace('[//]: # (note)\n\n', ''));
		await expect.poll(() => lines().length).toBe(4);
		(
			lines()[0].nextElementSibling!.querySelector('button') as HTMLElement
		).click();
		await expect.poll(prose).toBeTruthy();
		await userEvent.keyboard('New.{Escape}');
		await expect
			.poll(() => host.text)
			.toContain('lines -->\n\nNew.\n\n# Title');
	});

	it('leaves what the reader looks at where it is as Edit goes on and off', async () => {
		await page.viewport(900, 700);
		const many = Array.from(
			{ length: 30 },
			(_, i) => `<!-- ${i} -->\n\nPart ${i} of the text.`
		).join('\n\n');
		const { viewer, target } = await show(`${many}\n`, false);
		Object.assign(target.style, { height: '400px', overflow: 'auto' });
		const part = (n: number) =>
			[...document.querySelectorAll('.au-markdown p')].find((p) =>
				p.textContent.startsWith(`Part ${n} `)
			)!;
		target.scrollTop +=
			part(15).getBoundingClientRect().top
			- target.getBoundingClientRect().top
			- 5;
		const settled = () => new Promise((r) => setTimeout(r, 200));
		await settled();
		const was = part(15).getBoundingClientRect().top;
		for (const on of [true, false]) {
			viewer.update({ editing: on });
			await expect.poll(() => lines().length).toBe(on ? 30 : 0);
			await settled();
			expect(
				Math.abs(part(15).getBoundingClientRect().top - was)
			).toBeLessThanOrEqual(2);
		}
	});
});
