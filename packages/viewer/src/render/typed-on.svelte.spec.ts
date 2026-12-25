// A host may take a moment to write a change and to show it. What is typed meanwhile stays, in every kind of field.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { editing } from '../document/value-edits-testing';
import { writeTyped } from './open-fields';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LONG = 'A long note that goes on. '.repeat(8).trim();

const field = () =>
	document.querySelector<HTMLInputElement>('.rename input, .rename textarea');
const prose = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');

async function click(find: () => HTMLElement | null | undefined) {
	await expect.poll(find).toBeTruthy();
	await page.elementLocator(find()!).click();
}
const cell = (column: string) => () =>
	document.querySelector<HTMLElement>(`td[data-key="${column}"]`);

describe.each([60, 300])('a host that answers after %i ms', (late) => {
	it.each([
		['a cell', 'sku,note\nA-1,red\nB-2,blue\n', 'a.csv'],
		['a long text', `sku,note\nA-1,${LONG}\nB-2,blue\n`, 'a.csv']
	])('keeps what is typed in %s after Ctrl+S', async (_, text, name) => {
		const { host } = editing(
			text,
			name,
			true,
			{ auiOptions: { note: { width: 260 } } },
			late * 2
		);
		await click(
			() =>
				cell('note')()?.querySelector<HTMLElement>('.au-text') ?? cell('note')()
		);
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}one');
		const saved = writeTyped({ stay: true });
		await userEvent.keyboard(' two');
		await saved;
		await wait(late * 2 + 50);
		expect(field()?.value).toBe('one two');
		await userEvent.keyboard('{Tab}');
		await expect.poll(() => host.text).toContain('A-1,one two');
	});

	it('keeps what is typed in an object’s field after Ctrl+S', async () => {
		const { host } = editing(
			'{"name":"red","n":1}',
			'a.json',
			true,
			{},
			late * 2
		);
		await click(() =>
			[...document.querySelectorAll<HTMLElement>('*')].findLast(
				(el) => el.textContent?.trim() === 'red' && el.children.length === 0
			)
		);
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard('{Control>}a{/Control}one');
		const saved = writeTyped({ stay: true });
		await userEvent.keyboard(' two');
		await saved;
		await wait(late * 2 + 50);
		expect(field()?.value).toBe('one two');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toContain('"one two"');
	});

	it('keeps what is typed in a block’s name after Ctrl+S', async () => {
		const { host } = editing(
			'# T\n\n```csv #red\na,b\n1,2\n3,4\n```\n',
			'a.md',
			true,
			{},
			late * 2
		);
		const name = () =>
			document.querySelector<HTMLInputElement>('.quiet-field input');
		await click(name);
		await userEvent.keyboard('{Control>}a{/Control}one');
		const saved = writeTyped({ stay: true });
		await userEvent.keyboard('two');
		await saved;
		await wait(late * 2 + 50);
		expect(name()?.value).toBe('onetwo');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => host.text).toContain('#onetwo\n');
	});

	it.each(['{Escape}', 'Ctrl+S'])(
		'keeps what is typed in a paragraph after %s, the page drawn anew before the answer too',
		async (key) => {
			const MD = '# T\n\nFirst.\n\nLast.\n';
			const { host, viewer } = editing(MD, 'a.md', true, {}, late * 2);
			await click(() =>
				[...document.querySelectorAll<HTMLElement>('.au-prose-editable')].find(
					(p) => p.textContent === 'Last.'
				)
			);
			await expect.poll(prose).toBeTruthy();
			await userEvent.keyboard('{Control>}{End}{/Control}Z');
			let saved: Promise<unknown> = Promise.resolve();
			if (key === 'Ctrl+S') {
				saved = writeTyped({ stay: true });
				// What is beside the file changed: the page gets the text it has again.
				viewer.update({ auiOptions: { $: { title: 'Party' } } });
			} else await userEvent.keyboard(key);
			await userEvent.keyboard('YX');
			await saved;
			await wait(late * 2 + 80);
			expect(prose()?.textContent).toBe('Last.ZYX');
			await userEvent.keyboard('{Escape}');
			await expect.poll(() => host.text).toContain('Last.ZYX');
		}
	);
});
