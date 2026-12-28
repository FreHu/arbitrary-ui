// A code fence typed without its end is closed as the text is written, however the field is left: nobody is asked.
import { beforeAll, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { draftHost, editing } from '../../document/value-edits-testing';
import '../layout.css';

beforeAll(() => import('./live-markdown'));

const FILE = 'One.\n\nTwo.\n';
const CLOSED = 'One.\n\n```json\n[1, 2]\n```\n\nTwo.\n';

const field = () =>
	document.querySelector<HTMLElement>('.au-prose-field .cm-content');
/** Opens a new block after the first and types in it. */
async function typeBlock(keys: string) {
	const add = () =>
		document.querySelector<HTMLElement>('p + .au-prose-insert button');
	await expect.poll(add).toBeTruthy();
	add()!.click();
	await expect.poll(field).toBeTruthy();
	await userEvent.keyboard(keys);
}
const OPENED = '```json{Enter}[[1, 2]';

it.each([
	['Esc', '{Escape}'],
	['Ctrl+Enter', '{Control>}{Enter}{/Control}'],
	['the closer typed too, and Esc', '{Enter}```{Escape}']
])('left by %s, the block shows and Ctrl+Z takes it back', async (_, keys) => {
	const { host } = editing(FILE, 'a.md');
	await typeBlock(OPENED + keys);
	await expect.poll(() => host.text).toBe(CLOSED);
	await expect.poll(field).toBeNull();
	await expect
		.poll(() => document.querySelector('.au-numbers')?.textContent)
		.toContain('1, 2');
	await userEvent.keyboard('{Control>}z{/Control}');
	await expect.poll(() => host.text).toBe(FILE);
});

it('left by a click elsewhere, it is closed too', async () => {
	const { host } = editing(FILE, 'a.md');
	await typeBlock(OPENED);
	await userEvent.click(
		[...document.querySelectorAll('p')].find((p) => p.textContent === 'Two.')!
	);
	await expect.poll(() => host.text).toBe(CLOSED);
});

it('the / list leaves the same in the file', async () => {
	const { host } = editing(FILE, 'a.md');
	await typeBlock('/code json');
	await expect
		.poll(() => document.querySelectorAll('.cm-tooltip-autocomplete li').length)
		.toBeGreaterThan(0);
	// The list takes no Enter in its first 75 ms.
	await new Promise((r) => setTimeout(r, 150));
	await userEvent.keyboard('{Enter}[[1, 2]{Escape}');
	await expect.poll(() => host.text).toBe(CLOSED);
});

it('is closed in the file while it is typed, the field left as typed', async () => {
	const h = draftHost(FILE, 'a.md', 0);
	await typeBlock(OPENED);
	await expect.poll(h.text).toBe(CLOSED);
	expect(field()!.textContent).not.toMatch(/```$/);
	await userEvent.keyboard(' ');
	await userEvent.keyboard('{Backspace}{Backspace}, 3]');
	await expect.poll(h.text).toBe(CLOSED.replace('2]', '2, 3]'));
	await userEvent.keyboard('{Escape}');
	await expect.poll(field).toBeNull();
	expect(h.text()).toBe(CLOSED.replace('2]', '2, 3]'));
	expect(h.undoes()).toEqual([FILE]);
});
