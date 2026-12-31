// The keys of a page that shows one file, where it sits in a shadow root as in DeepSeek Harness's tab: a
// key pressed in there reaches the window as if pressed on the root's host, a plain box.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { viewerDoc } from '../document/doc-testing';
import { preloadLive } from '../render/markdown/ProseField.svelte';
import { mountPage, storage } from './toolbar-testing';

const TEXT = 'First here.\n\nSecond one.\n\n| A |\n| - |\n| 1 |\n';

it('keeps an outline hidden for the next document, in the host’s store alone', async () => {
	await page.viewport(1400, 900);
	const text = ['One', 'Two', 'Three', 'Four']
		.map((h) => `## ${h}\n\n${'Some words. '.repeat(80)}\n`)
		.join('\n');
	const button = page.getByRole('button', {
		name: t('document.outline'),
		exact: true
	});
	/** Opens the document on a page of its own, whose host keeps what is picked in `store`. */
	const opened = (store: ReturnType<typeof storage>) => {
		const box = document.createElement('div');
		document.body.append(box);
		onTestFinished(() => box.remove());
		const { destroy } = mountPage(
			box,
			(toolbar) => viewerDoc(text, { name: 'a.md', ...toolbar.chosen }),
			store,
			{ target: box }
		);
		return async () => {
			await destroy();
			box.remove();
		};
	};
	const store = storage();
	let close = opened(store);
	await button.click();
	await expect.element(button).toHaveAttribute('aria-pressed', 'false');
	await close();
	close = opened(store);
	await expect.element(button).toHaveAttribute('aria-pressed', 'false');
	await close();
	close = opened(storage());
	await expect.element(button).toHaveAttribute('aria-pressed', 'true');
	await close();
	expect(
		Object.keys(localStorage).filter((k) => k.includes('arbitrary-ui'))
	).toEqual([]);
});

/** Shows TEXT in a shadow root, or in the page itself, under its toolbar; the host writes each change at once. */
function shown(inShadow: boolean, store = storage()) {
	const box = document.createElement('div');
	document.body.append(box);
	const root = inShadow ? box.attachShadow({ mode: 'open' }) : box;
	const target = document.createElement('div');
	root.append(target);
	const host = { text: TEXT };
	const { viewer, toolbar, destroy } = mountPage(
		target,
		(toolbar) =>
			viewerDoc(TEXT, {
				name: 'notes.md',
				...toolbar.chosen,
				writeText: (c) => {
					host.text = c.of.slice(0, c.start) + c.text + c.of.slice(c.end);
					viewer.update({ text: host.text });
					return Promise.resolve(undefined);
				}
			}),
		store,
		{ target }
	);
	onTestFinished(async () => {
		await destroy();
		box.remove();
	});
	const find = <T extends Element = HTMLElement>(css: string) =>
		root.querySelector<T>(css);
	const paragraph = (text: string) =>
		[...root.querySelectorAll<HTMLElement>('.au-prose-editable')].find((p) =>
			p.textContent?.includes(text)
		);
	const editing = () =>
		find('.edit-values')?.getAttribute('aria-pressed') === 'true';
	/** Opens the paragraph holding `text`, the cursor at its end. */
	const open = async (text: string) => {
		await expect.poll(() => paragraph(text)).toBeTruthy();
		// With the mouse: a field waits while the page hasn't the keyboard, which a script's click doesn't give it.
		await userEvent.click(paragraph(text)!);
		await expect.poll(() => find('.au-prose-field .cm-focused')).toBeTruthy();
		await userEvent.keyboard('{Control>}{End}{/Control}');
	};
	return {
		host,
		find,
		open,
		editing,
		search: () => find(`button[aria-label="${t('find.open')}"]`)?.click(),
		viewer,
		toolbar
	};
}

preloadLive();

describe.each([
	['in a shadow root', true],
	['in the page itself', false]
])('the keys of a file shown %s', (_, inShadow) => {
	it('type into the open paragraph, and act on the page once it is closed', async () => {
		const { host, find, open, editing } = shown(inShadow);
		await expect.poll(() => find('.edit-values')).toBeTruthy();
		find('.edit-values')!.click();
		await expect.poll(editing).toBe(true);
		await open('First');
		await userEvent.keyboard(' e?');
		expect(editing()).toBe(true);
		await expect
			.element(page.getByRole('dialog', { name: t('keys.title') }))
			.not.toBeInTheDocument();
		await userEvent.keyboard('{Control>}{Enter}{/Control}');
		await expect.poll(() => host.text).toBe(TEXT.replace('here.', 'here. e?'));

		// Outside a field, they are the page's.
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => host.text).toBe(TEXT);
		await userEvent.keyboard('e');
		await expect.poll(editing).toBe(false);
	});

	it('leave what is typed written as a tap on the pencil ends the editing', async () => {
		const { host, find, open, editing } = shown(inShadow);
		await expect.poll(() => find('.edit-values')).toBeTruthy();
		find('.edit-values')!.click();
		await open('First');
		await userEvent.keyboard(' XYZ');
		// A tap: the field loses the keyboard and the pencil its click in one task.
		find('.au-prose-field .cm-content')!.blur();
		find('.edit-values')!.click();
		await expect.poll(editing).toBe(false);
		expect(host.text).toBe(TEXT.replace('here.', 'here. XYZ'));

		// Refused, the field stays with its reason, and the editing on.
		find('.edit-values')!.click();
		await open('Second');
		await userEvent.keyboard('{Enter}{Enter}<!-- x');
		find('.au-prose-field .cm-content')!.blur();
		find('.edit-values')!.click();
		await expect.poll(() => find('.problem')).toBeTruthy();
		expect(editing()).toBe(true);
		expect(host.text).toBe(TEXT.replace('here.', 'here. XYZ'));
	});

	it('type into the search, whose Ctrl+Z is its own', async () => {
		const { host, find, open, editing, search } = shown(inShadow);
		await expect.poll(() => find('.edit-values')).toBeTruthy();
		find('.edit-values')!.click();
		await open('First');
		await userEvent.keyboard(' More.{Control>}{Enter}{/Control}');
		const changed = TEXT.replace('here.', 'here. More.');
		await expect.poll(() => host.text).toBe(changed);
		search();
		const box = () =>
			find<HTMLInputElement>('input[type=search], input[role=combobox]');
		await expect.poll(box).toBeTruthy();
		await userEvent.keyboard('e?');
		expect(box()!.value).toBe('e?');
		expect(editing()).toBe(true);
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => box()!.value).not.toBe('e?');
		expect(host.text).toBe(changed);
	});
});

describe('Edit, as the reader left it', () => {
	const pencil = (p: ReturnType<typeof shown>) =>
		p.find<HTMLElement>('.edit-values')!;

	it('is on for the next page, and off again once turned off', async () => {
		const store = storage();
		const first = shown(false, store);
		expect(first.editing()).toBe(false);
		pencil(first).click();
		await expect.poll(first.editing).toBe(true);
		const next = shown(false, store);
		await next.open('First');
		expect(next.editing()).toBe(true);
		pencil(next).click();
		await expect.poll(next.editing).toBe(false);
		expect(shown(false, store).editing()).toBe(false);
	});

	it('stays over a file that can’t be changed, dimmed there with the reason, and works on it', async () => {
		const p = shown(false);
		pencil(p).click();
		await expect.poll(p.editing).toBe(true);
		p.viewer.update({ name: 'notes.yaml', text: 'a: 1\n' });
		await expect
			.poll(() => pencil(p).dataset.tooltip)
			.toBe(t('document.editBlockedOn', { why: 'format' }));
		expect(p.editing()).toBe(true);
		expect(pencil(p).classList.contains('blocked')).toBe(true);
		pencil(p).click();
		await expect
			.poll(() => pencil(p).dataset.tooltip)
			.toBe(t('document.editBlockedOff', { why: 'format' }));
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.keyboard('e');
		await expect.poll(p.editing).toBe(true);
		p.viewer.update({ name: 'notes.md', text: TEXT });
		await p.open('First');
		expect(pencil(p).dataset.tooltip).toBe(t('document.editTitle'));
	});

	it('stays while a file stops reading for a moment', async () => {
		const p = shown(false);
		pencil(p).click();
		p.viewer.update({ name: 'a.json', text: '[{"a": 1}]' });
		await expect.poll(() => p.find('.au-editing')).toBeTruthy();
		p.viewer.update({ text: '[{"a": 1}' });
		await new Promise((r) => setTimeout(r, 100));
		expect(p.editing()).toBe(true);
		p.viewer.update({ text: '[{"a": 2}]' });
		await expect.poll(() => p.find('.au-editing')).toBeTruthy();
	});

	it('follows another open page, what is typed here written first', async () => {
		const store = storage();
		const [here, there] = [shown(false, store), shown(true, store)];
		pencil(there).click();
		await expect.poll(there.editing).toBe(true);
		here.toolbar.reload();
		await expect.poll(here.editing).toBe(true);
		await here.open('First');
		await userEvent.keyboard(' XYZ');
		pencil(there).click();
		await expect.poll(there.editing).toBe(false);
		here.toolbar.reload();
		await expect.poll(here.editing).toBe(false);
		expect(here.host.text).toBe(TEXT.replace('here.', 'here. XYZ'));
	});
});
