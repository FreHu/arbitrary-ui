// The keys of a page that shows one file, where it sits in a shadow root as in DeepSeek Harness's tab: a
// key pressed in there reaches the window as if pressed on the root's host, a plain box.
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { viewerDoc } from '../document/doc-testing';
import { mountOwnViewer } from '../mount.svelte';
import { preloadLive } from '../render/markdown/ProseField.svelte';
import { mountToolbar } from './toolbar';

const TEXT = 'First here.\n\nSecond one.\n\n| A |\n| - |\n| 1 |\n';

/** Shows TEXT in a shadow root, or in the page itself, under its toolbar; the host writes each change at once. */
function shown(inShadow: boolean) {
	const box = document.createElement('div');
	document.body.append(box);
	const root = inShadow ? box.attachShadow({ mode: 'open' }) : box;
	const target = document.createElement('div');
	root.append(target);
	const host = { text: TEXT };
	const at: { viewer?: ReturnType<typeof mountOwnViewer> } = {};
	const toolbar = mountToolbar(
		{ load: () => null, save: () => {} },
		() => at.viewer,
		{ target }
	);
	at.viewer = mountOwnViewer(
		target,
		viewerDoc(TEXT, {
			name: 'notes.md',
			writeText: (c) => {
				host.text = c.of.slice(0, c.start) + c.text + c.of.slice(c.end);
				at.viewer?.update({ text: host.text });
				return Promise.resolve(undefined);
			}
		}),
		{ fillsWindow: true, canEdit: (on) => toolbar.canEdit(on) }
	);
	onTestFinished(async () => {
		await at.viewer?.destroy();
		await toolbar.destroy();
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
		paragraph(text)!.click();
		await expect.poll(() => find('.au-prose-field .cm-focused')).toBeTruthy();
		await userEvent.keyboard('{Control>}{End}{/Control}');
	};
	return { host, find, open, editing, search: () => at.viewer?.search() };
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
		await userEvent.keyboard('{Enter}```{Enter}x');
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
