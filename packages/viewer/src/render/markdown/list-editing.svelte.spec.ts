// A list of a markdown file changed on the page: added to, ticked, and where the keyboard is after.
import { EditorView } from '@codemirror/view';
import { beforeAll, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { editing } from '../../document/value-edits-testing';
import '../layout.css';

const MD =
	'# Shop\n\n- [ ] Milk\n- [ ] Bread\n    - [ ] Rye\n\n## Tools\n\n* saw\n* axe\n\nEnd.\n';

// The field's code loads once, on the first: the specs are about the field after that.
beforeAll(() => import('./live-markdown'));

const lists = () => [
	...document.querySelectorAll<HTMLElement>('.au-markdown > :is(ul, ol)')
];
const boxes = () => [
	...document.querySelectorAll<HTMLInputElement>('.au-markdown input')
];
const add = (n: number) =>
	page.getByRole('button', { name: t('table.addItem') }).nth(n);
const view = () => {
	const el = document.querySelector<HTMLElement>('.au-prose-field .cm-editor');
	return el && EditorView.findFromDOM(el);
};
const typed = () => {
	const v = view();
	if (!v) return undefined;
	const at = v.state.selection.main.head;
	const text = v.state.doc.toString();
	return `${text.slice(0, at)}|${text.slice(at)}`;
};
async function open(text = MD, on = true, late?: number) {
	const shown = editing(text, 'shop.md', on, {}, late);
	await expect.poll(() => lists().length).toBeGreaterThan(0);
	if (on) await expect.element(add(0)).toBeVisible();
	return shown;
}

describe('Add item', () => {
	it('is under each list while Edit is on, and only then', async () => {
		const { viewer } = await open(MD, false);
		await expect.element(add(0)).not.toBeInTheDocument();
		viewer.update({ editing: true });
		await expect.element(add(1)).toBeVisible();
		await expect.element(add(2)).not.toBeInTheDocument();
	});

	it.each([undefined, 200])(
		'by keyboard, opens the list on a new item and comes back to the list (a host that takes %s ms)',
		async (late) => {
			const { host } = await open(MD, true, late);
			(add(0).element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			await expect
				.poll(typed)
				.toBe('- [ ] Milk\n- [ ] Bread\n    - [ ] Rye\n- [ ] |');
			await expect.poll(() => view()?.hasFocus).toBe(true);
			// Enter once more leaves an item waiting for text: it isn't written.
			await userEvent.keyboard('Jam{Enter}{Escape}');
			await expect
				.poll(() => host.text)
				.toBe(MD.replace('Rye\n', 'Rye\n- [ ] Jam\n'));
			await expect.poll(() => lists()[0].textContent).toContain('Jam');
			await expect.poll(() => document.activeElement).toBe(lists()[0]);
		}
	);

	it('by tap from one list to the next, writes the first and opens the second as it is then', async () => {
		const { host } = await open();
		await add(0).click();
		await expect.poll(typed).toContain('- [ ] |');
		await userEvent.keyboard('Jam');
		await add(1).click();
		await expect.poll(typed).toBe('* saw\n* axe\n* |');
		await userEvent.keyboard('nail');
		await page.getByText('End.').click();
		await expect
			.poll(() => host.text)
			.toBe(
				MD.replace('Rye\n', 'Rye\n- [ ] Jam\n').replace(
					'axe\n',
					'axe\n* nail\n'
				)
			);
	});

	it('keeps Windows line ends', async () => {
		const { host } = await open('- [ ] Milk\r\n- [ ] Bread\r\n\r\nEnd.\r\n');
		await add(0).click();
		await expect.poll(typed).toContain('- [ ] |');
		await userEvent.keyboard('Jam{Escape}');
		await expect
			.poll(() => host.text)
			.toBe('- [ ] Milk\r\n- [ ] Bread\r\n- [ ] Jam\r\n\r\nEnd.\r\n');
	});

	it('writes nothing for an item left empty', async () => {
		const { changes } = await open();
		await add(0).click();
		await expect.poll(typed).toContain('- [ ] |');
		await userEvent.keyboard('{Escape}');
		await expect.poll(view).toBeNull();
		expect(changes).toEqual([]);
	});
});

describe('a list started in an empty file', () => {
	it('has the keyboard once it is written', async () => {
		const { host } = editing('', 'shop.md');
		await page.getByRole('button', { name: t('value.markdownInsert') }).click();
		await expect.poll(() => view()?.hasFocus).toBe(true);
		await userEvent.keyboard('[[] Milk{Enter}Bread{Enter}{Escape}');
		await expect.poll(() => host.text).toBe('- [ ] Milk\n- [ ] Bread\n');
		await expect.poll(() => lists().length).toBe(1);
		await expect.poll(() => document.activeElement).toBe(lists()[0]);
	});
});

describe('Delete done items', () => {
	const button = () =>
		page.getByRole('button', { name: t('value.markdownDeleteDone') });

	it('takes out the ticked, and one Ctrl+Z brings them all back', async () => {
		const DONE =
			'1. [x] Milk\n2. [ ] Bread\n   - [x] Rye\n3. [x] Soap\n   - [ ] Green\n\nEnd.\n';
		const { host, changes } = await open(DONE);
		(button().element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => host.text)
			.toBe('1. [ ] Bread\n2. [x] Soap\n   - [ ] Green\n\nEnd.\n');
		expect(changes).toHaveLength(1);
		// Nothing left to delete: Soap has an open item under it.
		await expect.element(button()).not.toBeInTheDocument();
		await expect.poll(() => document.activeElement).toBe(lists()[0]);
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(DONE);
	});

	it('is only where something is ticked, and with Edit on', async () => {
		const { viewer } = await open('- [ ] a\n\nText\n\n* [x] b\n');
		await expect.element(button()).toBeVisible();
		viewer.update({ editing: false });
		await expect.element(button()).not.toBeInTheDocument();
	});
});

describe('on a touch screen', () => {
	it('buttons nest, move and close, the keyboard staying in the text', async () => {
		await page.viewport(390, 844);
		const { host } = await open('- [ ] Milk\n- [ ] Bread\n- [ ] Soap\n');
		await add(0).click();
		await userEvent.keyboard('Jam');
		await expect.poll(typed).toContain('Jam|');
		// Shown by a finger's screen alone (pointer: coarse), which the specs' browser hasn't: worked by their code.
		const bar = document.querySelector<HTMLElement>('.au-touch-keys')!;
		bar.style.display = 'flex';
		const press = (name: string) => page.getByRole('button', { name }).click();
		await press(t('value.markdownListNest'));
		await expect.poll(typed).toContain('- [ ] Soap\n  - [ ] Jam|');
		await press(t('value.markdownListUnnest'));
		await press(t('value.markdownListUp'));
		await expect.poll(typed).toContain('- [ ] Jam|\n- [ ] Soap');
		expect(view()?.hasFocus).toBe(true);
		for (const b of bar.querySelectorAll('button'))
			expect(b.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
		await page
			.getByRole('button', { name: t('value.markdownListDone'), exact: true })
			.click();
		await expect
			.poll(() => host.text)
			.toBe('- [ ] Milk\n- [ ] Bread\n- [ ] Jam\n- [ ] Soap\n');
		await page.viewport(1400, 1000);
	});
});

describe('a task’s box', () => {
	it('takes a click 24 px wide around it, on the page and in the field', async () => {
		const { host } = await open();
		const r = boxes()[0].getBoundingClientRect();
		const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
		const at = (dx: number, dy: number) => {
			const el = document.elementFromPoint(x + dx, y + dy)!;
			el.dispatchEvent(
				new MouseEvent('click', {
					bubbles: true,
					cancelable: true,
					clientX: x + dx,
					clientY: y + dy
				})
			);
		};
		at(-11, 11);
		await expect.poll(() => host.text).toContain('- [x] Milk');
		expect(view()).toBeNull();
		await expect.poll(() => boxes()[0].checked).toBe(true);
		at(11, -11);
		await expect.poll(() => host.text).toBe(MD);
		await expect.poll(() => boxes()[0].checked).toBe(false);
		await add(0).click();
		await expect.poll(typed).toContain('- [ ] |');
		at(-11, 11);
		await expect.poll(typed).toContain('- [x] Milk');
	});

	it('keeps the keyboard once it is ticked', async () => {
		const { host } = await open();
		boxes()[1].focus();
		await userEvent.keyboard(' ');
		await expect.poll(() => host.text).toContain('- [x] Bread');
		await expect.poll(() => boxes()[1].checked).toBe(true);
		await expect.poll(() => document.activeElement).toBe(boxes()[1]);
		await userEvent.keyboard(' ');
		await expect.poll(() => host.text).toBe(MD);
	});
});
