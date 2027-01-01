// Renders a document as the page does, without the editor, for the render specs.
import type { OwnKeys } from '@arbitrary-ui/core/infer/column-names';
import type { Snippet } from 'svelte';
import { afterAll, expect } from 'vitest';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { DuplicateKey } from '@arbitrary-ui/core/infer/duplicates';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseAui, type AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { uninstall } from '@arbitrary-ui/core/plugins';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { install, type ViewerPlugin } from '../plugins';
import Preview from './Preview.svelte';
import type {
	GroupCommands,
	PickedCommands,
	RowCommands
} from './table/row-commands';
import type { OpenLink } from './links';
import type { Paging, RulesFrom } from './context';
import type { ViewChoices } from '../document/view-choices.svelte';
import { renderView } from './render-once.svelte';
// Loads the page's stylesheet (the reset, fonts, hook classes), so cells lay out and align as they do there.
import './layout.css';

/** Shows `value` in a desktop-sized window: the tables lay out as they do for a reader at a screen. */
export async function show(
	value: unknown,
	auiOptions: AuiOptions = {},
	format: FormatOptions = { locale: 'en-US', timeZone: 'UTC' },
	more: {
		onviewedits?: (edits: AuiEdit[]) => void;
		log?: boolean;
		rowCommands?: RowCommands;
		pickedCommands?: PickedCommands;
		groupCommands?: GroupCommands;
		openLink?: OpenLink;
		rulesFrom?: RulesFrom;
		tableTools?: Snippet;
		openRow?: string;
		treeOpen?: boolean;
		choices?: ViewChoices;
		paging?: Paging;
		duplicates?: DuplicateKey[];
		schema?: string;
		ownKeys?: OwnKeys;
		schemaOptions?: AuiOptions;
	} = {}
) {
	// Waits for the resize event too (browser-setup.ts), which would close a menu opened before it.
	await page.viewport(1400, 1000);
	const shown = await renderView(Preview, {
		value,
		auiOptions,
		format,
		...more
	});
	// Padded as every host pads it at this width; the right side is Preview's gutter for its buttons.
	const root = document.querySelector<HTMLElement>('.au-root')!;
	root.style.paddingBlock = '0.5rem';
	root.style.paddingLeft = '1rem';
	await expect.poll(() => document.querySelector('.au-table')).toBeTruthy();
	return shown;
}

/**
 * Shows a table whose first row's `deep` cell holds `{ word }` 40 records down, past the depth
 * the page shows before a button.
 */
export async function showDeeplyNested(word: string) {
	let deep: unknown = { word };
	for (let i = 0; i < 40; i++) deep = { level: i, inner: deep };
	return show(
		[
			{ id: 1, deep },
			{ id: 2, deep: null }
		],
		{}
	);
}

/** Shows `value` in the preview at 1200×900, the files it names read from `files` by their path. */
export async function showWithFiles(
	value: unknown,
	files: Record<string, Blob>
) {
	await page.viewport(1200, 900);
	return renderView(Preview, {
		value,
		localFile: (path: string) => Promise.resolve(files[path])
	});
}

/** Shows a markdown file as the page does. */
export const showMarkdown = (text: string) =>
	renderView(Preview, { value: parseMarkdown(text) });

/** Reads a CSV file's rows as the viewer does: a markdown page's CSV block (`blocks/<page>/<name>.csv`). */
export const csvRows = (text: string) =>
	parseResponse(text, 'block.csv').value as Record<string, unknown>[];

export { renderOnce, renderView } from './render-once.svelte';

/**
 * Opens the list of a markdown document's headings from its rail (HeadingRail) where it is closed:
 * it shows a moment later, so call it inside `expect.poll`.
 */
export function openHeadings() {
	const rail = document.querySelector<HTMLElement>(
		'.au-heading-rail[aria-expanded="false"]'
	);
	if (rail && !document.querySelector('.au-heading-popup')) rail.click();
}

/** Lists the entries of a markdown document's list of headings, as they read, opening it first. */
export const headingEntries = () => {
	openHeadings();
	return [...document.querySelectorAll('.au-heading-entry')].map((e) =>
		e.textContent?.trim()
	);
};

/** Finds the entry marked as the section being read, opening the list first. */
export const currentHeading = () => {
	openHeadings();
	return document
		.querySelector('.au-heading-entry[aria-current]')
		?.textContent?.trim();
};

/** Finds the dash marked as the section being read, by its heading's place among the dashes. */
export const currentDash = () =>
	[...document.querySelectorAll('.au-heading-dash')].findIndex((d) =>
		d.classList.contains('current')
	);

/** Turns a plugin on for the spec file that calls this, and off after it. */
export function withPlugin(plugin: ViewerPlugin) {
	install(plugin);
	afterAll(() => uninstall(plugin.name));
}

/** Parses an example's aui file (imported with `?raw`) as the page parses the options tab. */
export function auiOf(raw: string): AuiOptions {
	const { auiOptions, errors } = parseAui(raw);
	if (errors.length) throw new Error(errors.join('\n'));
	return auiOptions;
}

/** Shows `data` with `options`; the edits Save view would write, read when asked. */
export async function showReporting(data: unknown, auiOptions = '{}') {
	let edits: AuiEdit[] = [];
	await show(data, auiOf(auiOptions), undefined, {
		onviewedits: (e) => (edits = e)
	});
	return () => edits;
}

/** Finds the outermost table. */
export const table = () =>
	document.querySelector<HTMLTableElement>('.au-table')!;

/** Finds a heading of the outermost table, by its text. */
export function heading(text: string): HTMLTableCellElement {
	const th = [
		...table().querySelectorAll<HTMLTableCellElement>('thead th')
	].find((t) => t.textContent?.trim().startsWith(text));
	if (!th) throw new Error(`no heading "${text}"`);
	return th;
}

/** Finds the Download choices of the open menu (image, SVG, CSV), as many as it offers. */
export const downloadChoices = () =>
	page.getByRole('menuitemradio', { name: t('menu.download') });

/** Right-clicks `el` just inside its top left corner: a menu opens where the pointer is. */
export function rightClick(el: Element) {
	const r = el.getBoundingClientRect();
	el.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left + 5,
			clientY: r.top + 5
		})
	);
}

/** Drags `el` sideways by `dx` px from its middle, as a mouse does: press, move, release. */
export function dragSideways(el: Element, dx: number) {
	const r = el.getBoundingClientRect();
	const at = (x: number) => ({
		pointerId: 1,
		button: 0,
		clientX: x,
		clientY: r.top + r.height / 2,
		bubbles: true
	});
	const x0 = r.left + r.width / 2;
	el.dispatchEvent(new PointerEvent('pointerdown', at(x0)));
	el.dispatchEvent(new PointerEvent('pointermove', at(x0 + dx)));
	el.dispatchEvent(new PointerEvent('pointerup', at(x0 + dx)));
}

/** Returns the first line of the tooltip on the element whose text is `text`: a field's description. */
export const tooltipOf = (text: string) =>
	[...document.querySelectorAll<HTMLElement>('[data-tooltip]')]
		.find((e) => e.textContent?.trim() === text)
		?.dataset.tooltip?.split('\n')[0];

export const bodyRows = () => [...table().querySelectorAll('tbody tr')];
export const selectedCount = () =>
	table().querySelectorAll('tbody tr.au-selected').length;

/** Returns the page's visible text, whitespace collapsed: toolbars, pager, chips and cells alike. */
export const text = () => document.body.innerText.replace(/\s+/g, ' ');

/** Lists the open context menu, a line per entry, with ticks and disabled entries marked. */
export function menuLines(): string[] {
	const m = document.querySelector('[role=menu]');
	if (!m) throw new Error('no menu open');
	const textOf = (el: Element) =>
		// The zero-width space an icon-only choice holds for its baseline counts as no text.
		(el.textContent ?? '').replace(/[\s\u200b]+/g, ' ').trim();
	const item = (el: Element) => {
		const text = textOf(el) || `[${el.getAttribute('aria-label') ?? ''}]`;
		const on = el.getAttribute('aria-checked') === 'true' ? ' [x]' : '';
		const off = (el as HTMLButtonElement).disabled ? ' (off)' : '';
		return `${text}${on}${off}`;
	};
	return [...m.children].flatMap((el) => {
		if (el.classList.contains('item-row'))
			return [
				[...el.querySelectorAll('[role^=menuitem]')]
					.map((o) => item(o))
					.join(' ')
			];
		const role = el.getAttribute('role');
		if (role === 'separator') return ['—'];
		if (role === 'group')
			return [
				`${el.getAttribute('aria-label')}:`,
				...[...el.querySelectorAll('[role^=menuitem]')].map(
					(o) => `  ${item(o)}`
				)
			];
		if (role?.startsWith('menuitem')) return [item(el)];
		// A heading or the title naming the column, with any icon buttons beside it by name.
		const icons = [...el.querySelectorAll('[role^=menuitem]')].map((o) => {
			const on = o.getAttribute('aria-checked') === 'true' ? ' [x]' : '';
			const off = (o as HTMLButtonElement).disabled ? ' (off)' : '';
			return `[${o.getAttribute('aria-label')}${on}${off}]`;
		});
		return [`» ${[textOf(el), ...icons].join(' ')}`];
	});
}

/**
 * Waits for the frame after a menu shows, and the work it leaves for then: whether the column's
 * values are all unique, counted once the menu is on screen.
 */
export const settled = () =>
	new Promise((r) =>
		requestAnimationFrame(() => setTimeout(() => setTimeout(r)))
	);

/** Right-clicks a heading, as a reader opens its menu, and lists the menu's lines once it has settled. */
export async function openHeadingMenu(text: string): Promise<string[]> {
	rightClick(heading(text));
	await expect.element(page.getByRole('menu')).toBeVisible();
	await settled();
	return menuLines();
}

/**
 * Picks `item` from a table toolbar's … menu (Select items, Show as code, Maximize), the first
 * table's unless `within` names another element holding one.
 */
export async function fromMore(item: string, within?: Element) {
	const more = () =>
		(within ?? document).querySelector<HTMLElement>(
			'.au-table-toolbar button.more'
		);
	// The table may still be drawing.
	await expect.poll(more).toBeTruthy();
	more()!.click();
	const line = () =>
		[
			...document.querySelectorAll<HTMLElement>('[role=menu] [role^=menuitem]')
		].find((b) => b.textContent?.trim().startsWith(item));
	await expect.poll(line).toBeTruthy();
	line()!.click();
}

/** Presses Esc and waits for the menu to go. */
export async function closeMenu() {
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => document.querySelector('[role=menu]')).toBeNull();
}

/** Finds the open column settings panel. */
export const settingsPanel = () =>
	document.querySelector<HTMLElement>('.au-column-settings');

/** Finds the side panel, while it shows. */
export const sidePanel = () =>
	document.querySelector<HTMLElement>('.au-side-panel');

/** Opens the side panel from the outermost table's columns button, unless it shows already. */
export async function openColumnsPanel() {
	if (!sidePanel())
		await page
			.getByRole('button', { name: t('table.chooseColumns'), exact: false })
			.first()
			.click();
	await expect.poll(sidePanel).toBeTruthy();
}

/**
 * Lists the side panel's columns as lines: the heading, `[x]` while shown, `(below)` while shown
 * on a line below each row.
 */
export const panelColumns = () =>
	[...(sidePanel()?.querySelectorAll('.list li') ?? [])].map((li) => {
		const label = li.querySelector('.label')?.textContent?.trim() ?? '';
		const shown = li.querySelector<HTMLInputElement>('input.shown')?.checked;
		const below =
			li.querySelector('.detail')?.getAttribute('aria-pressed') === 'true';
		return `${label}${shown ? ' [x]' : ''}${below ? ' (below)' : ''}`;
	});

/** Finds the side panel's checkbox that shows or hides a column, by its heading. */
export const panelShown = (column: string) =>
	page.getByRole('checkbox', { name: t('sidePanel.show', { column }) });

/** Finds the side panel's button that shows a column below each row, by its heading. */
export const panelBelow = (column: string) =>
	page.getByRole('button', {
		name: t('menu.detailField', { field: column })
	});

/**
 * Right-clicks `target` (a heading or a cell) and opens its column's settings panel from the menu;
 * resolves once the panel shows.
 */
export async function openSettings(target: Element) {
	rightClick(target);
	await expect.element(page.getByRole('menu')).toBeVisible();
	await userEvent.click(
		page
			.getByRole('group', { name: t('menu.column'), exact: true })
			.getByRole('menuitemradio', { name: t('common.settings') })
	);
	await expect.poll(settingsPanel).toBeTruthy();
	await settled();
}

/** Opens the panel's group `name`, unless it is open already. */
export async function openPanelGroup(name: string) {
	const button = [
		...settingsPanel()!.querySelectorAll<HTMLButtonElement>('.summary')
	].find((b) => b.querySelector('.name')?.textContent?.trim() === name);
	if (!button) throw new Error(`no group "${name}" in the panel`);
	if (button.getAttribute('aria-expanded') !== 'true')
		await userEvent.click(button);
}

/** Lists the panel's choices, in the open group `group` or everywhere, as "label preview [x]" or "(off)". */
export function panelChoices(group?: string): string[] {
	const within = group
		? [...settingsPanel()!.querySelectorAll('.field')].find(
				(f) => f.querySelector('.summary .name')?.textContent?.trim() === group
			)
		: settingsPanel();
	return [
		...(within?.querySelectorAll<HTMLButtonElement>('.choice-line') ?? [])
	].map((b) =>
		[
			b.querySelector('.label')?.textContent?.trim(),
			b.querySelector('.out')?.textContent?.trim(),
			b.getAttribute('aria-pressed') === 'true' ? '[x]' : '',
			b.disabled ? '(off)' : ''
		]
			.filter(Boolean)
			.join(' ')
	);
}

/** Clicks the panel's button named `name`: a choice, a pick on a row, or a switch. */
export async function panelClick(name: string) {
	const button = [
		...settingsPanel()!.querySelectorAll<HTMLButtonElement>(
			'button[aria-pressed]'
		)
	].find(
		(b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name
	);
	if (!button) throw new Error(`no button "${name}" in the panel`);
	await userEvent.click(button);
}

/** Fires a pointer event of `pointerType` (`mouse`, `touch`) at the middle of `target`. */
export function pointer(target: Element, type: string, pointerType: string) {
	const r = target.getBoundingClientRect();
	target.dispatchEvent(
		new PointerEvent(type, {
			bubbles: type !== 'pointerleave',
			pointerType,
			clientX: r.left + r.width / 2,
			clientY: r.top + r.height / 2
		})
	);
}
