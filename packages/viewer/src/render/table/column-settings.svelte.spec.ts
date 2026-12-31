// The column settings panel: opened from a column's menu, it sets how the column's values read, each
// choice previewing a value, and stays open while you work. Each setting goes to Save view.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { KEY_COLUMN } from '@arbitrary-ui/core/infer/shape';
import {
	auiOf,
	closeMenu,
	heading,
	menuLines,
	openPanelGroup,
	openSettings,
	panelChoices,
	panelClick,
	renderOnce,
	rightClick,
	settingsPanel,
	show,
	sidePanel,
	table
} from '../table-testing';

const payments = [
	{
		id: 'pay_1',
		card: '4242 4242 4242 4242',
		amount: 30,
		duration: 90,
		started: '2024-03-05T14:30:00',
		style: 'body { color: red }'
	},
	{
		id: 'pay_2',
		card: '5555 5555 5555 4444',
		amount: 10,
		duration: 30,
		started: '2024-03-05T15:00:00',
		style: 'p { margin: 0 }'
	}
];

/** Lists the column's cells as shown, top to bottom. */
const cells = (key: string) =>
	[...table().querySelectorAll(`tbody .au-td[data-key="${key}"]`)].map((td) =>
		td.textContent?.trim()
	);

const firstCell = (key: string) =>
	table().querySelector(`tbody .au-td[data-key="${key}"]`)!;

/** Names the Auto line of a number column. */
const autoNumber = () =>
	t('menu.formatFrom', {
		kind: t('value.fieldKind', { kind: 'number' }),
		from: 'values'
	});

const formatName = (format: 'percent' | 'bytes' | 'email' | 'code') =>
	t('menu.formatName', { format });

describe('the column settings panel', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(payments, {}, undefined, { onviewedits: (e) => (edits = e) })
	);

	it('opens from a column’s menu, which keeps its actions and no longer lists the settings', async () => {
		rightClick(heading('Card'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		const lines = menuLines();
		// The settings are the Column row's last button, not a line of their own.
		expect(lines).not.toContain(t('columnSettings.open'));
		expect(lines.some((l) => l.startsWith(t('menu.mask')))).toBe(false);
		await userEvent.click(
			page
				.getByRole('group', { name: t('menu.column'), exact: true })
				.getByRole('menuitemradio', { name: t('common.settings') })
		);
		await expect
			.element(
				page.getByRole('complementary', {
					name: t('columnSettings.title', { column: 'Card' })
				})
			)
			.toBeVisible();
	});

	it('each mask previews the right-clicked value; a pick masks every row and stays open', async () => {
		await openSettings(firstCell('card'));
		await openPanelGroup(t('menu.mask'));
		expect(panelChoices()).toContain(
			`${t('menu.maskEnds')} •••• •••• •••• 4242`
		);
		expect(settingsPanel()?.textContent).toContain(t('menu.maskHint'));
		await panelClick(t('menu.maskEnds'));
		await expect
			.poll(() => cells('card'))
			.toEqual(['•••• •••• •••• 4242', '•••• •••• •••• 4444']);
		expect(settingsPanel()).toBeTruthy();
		expect(edits).toContainEqual({
			pattern: '$[].card',
			option: 'mask',
			value: 'ends'
		});
	});

	// Which formats are listed and what each previews is value-settings.spec.ts's: here, the wiring.
	it('lists only the formats that can show the value, each previewing it', async () => {
		await openSettings(firstCell('amount'));
		await openPanelGroup(t('menu.format'));
		const choices = panelChoices(t('menu.format'));
		// Auto names what it reads the value as, without the value: the cell shows that.
		expect(choices[0]).toBe(`${autoNumber()} [x]`);
		expect(choices).toContain(`${formatName('percent')} 30%`);
		await panelClick(formatName('percent'));
		await expect.poll(() => cells('amount')).toEqual(['30%', '10%']);
		expect(edits).toContainEqual({
			pattern: '$[].amount',
			option: 'format',
			value: 'percent'
		});
		// Auto again, for the next tests.
		await panelClick(autoNumber());
	});

	it('Number sets the decimals', async () => {
		await openPanelGroup(t('menu.number'));
		await panelClick('2');
		await expect.poll(() => cells('amount')).toEqual(['30.00', '10.00']);
		expect(edits).toContainEqual({
			pattern: '$[].amount',
			option: 'decimals',
			value: 2
		});
	});

	it('opening another column’s settings switches the panel to it', async () => {
		await openSettings(heading('Duration'));
		expect(document.querySelectorAll('.au-column-settings')).toHaveLength(1);
		// Under its own line in the panel's list.
		expect(
			settingsPanel()!
				.closest('li')
				?.querySelector('.label')
				?.textContent?.trim()
		).toBe('Duration');
	});

	it('a duration without a unit offers its units', async () => {
		await panelClick('min');
		await expect.poll(() => cells('duration')).toEqual(['1.5 h', '30 min']);
		expect(edits).toContainEqual({
			pattern: '$[].duration',
			option: 'sourceUnit',
			value: 'min'
		});
	});

	it('any number column takes a unit, and gives it back', async () => {
		await openSettings(heading('Amount'));
		await openPanelGroup(t('menu.unit'));
		await panelClick('kg');
		await expect.poll(() => cells('amount')).toEqual(['30.00 kg', '10.00 kg']);
		expect(edits).toContainEqual({
			pattern: '$[].amount',
			option: 'sourceUnit',
			value: 'kg'
		});
		// Number's decimals have an Auto too.
		const unit = [...settingsPanel()!.querySelectorAll('.field')].find(
			(f) => f.querySelector('.name')?.textContent?.trim() === t('menu.unit')
		)!;
		await userEvent.click(unit.querySelector('.choice-line')!);
		await expect.poll(() => cells('amount')).toEqual(['30.00', '10.00']);
	});

	it('a time without a zone offers UTC, and keeps the line once set', async () => {
		await openSettings(heading('Started'));
		await panelClick('UTC');
		expect(edits).toContainEqual({
			pattern: '$[].started',
			option: 'sourceZone',
			value: 'UTC'
		});
		await expect
			.poll(() =>
				[
					...settingsPanel()!.querySelectorAll('.pick[aria-pressed="true"]')
				].map((b) => b.textContent?.trim())
			)
			.toContain('UTC');
	});

	it('Text styles combine', async () => {
		await openSettings(heading('ID'));
		await openPanelGroup(t('menu.text'));
		await panelClick(t('menu.textBold'));
		await panelClick(t('menu.textItalic'));
		expect(edits).toContainEqual({
			pattern: '$[].id',
			option: 'text',
			value: ['bold', 'italic']
		});
	});

	it('under Code, the language can be named', async () => {
		await openSettings(heading('Style'));
		await openPanelGroup(t('menu.format'));
		await panelClick(formatName('code'));
		await panelClick('CSS');
		expect(edits).toContainEqual({
			pattern: '$[].style',
			option: 'language',
			value: 'css'
		});
	});

	it('Names the items writes the table’s title', async () => {
		await panelClick(t('menu.namesItems'));
		expect(edits).toContainEqual({
			pattern: '$',
			option: 'title',
			value: 'style'
		});
	});

	it('with a color scale on, its range is typed beside it', async () => {
		await openSettings(heading('Amount'));
		await panelClick(t('menu.colorShade'));
		const field = page.getByRole('textbox', { name: t('menu.colorRange') });
		await userEvent.fill(field, '0 – 50');
		await userEvent.keyboard('{Enter}');
		await expect
			.poll(() => edits)
			.toContainEqual({
				pattern: '$[].amount',
				option: 'range',
				value: [0, 50]
			});
	});

	it('the label and description are typed in the panel', async () => {
		const label =
			settingsPanel()!.querySelector<HTMLInputElement>('input.text')!;
		await userEvent.fill(label, 'Price');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => heading('Price').textContent).toContain('Price');
		const description =
			settingsPanel()!.querySelector<HTMLTextAreaElement>('textarea')!;
		await userEvent.fill(description, 'Before tax.');
		await userEvent.keyboard('{Enter}');
		expect(edits).toContainEqual({
			pattern: '$[].amount',
			option: 'description',
			value: 'Before tax.'
		});
	});

	it('Esc closes it', async () => {
		settingsPanel()!.querySelector<HTMLElement>('input, button')!.focus();
		await userEvent.keyboard('{Escape}');
		await expect.poll(settingsPanel).toBeNull();
	});
});

describe('a mask the aui file sets', () => {
	let edits: AuiEdit[] = [];
	renderOnce(() =>
		show(payments, auiOf('{ "card": { "mask": "redact" } }'), undefined, {
			onviewedits: (e) => (edits = e)
		})
	);

	it('is ticked, its previews show the value as written in the file, and turned off it leaves the file', async () => {
		await openSettings(firstCell('card'));
		await openPanelGroup(t('menu.mask'));
		expect(panelChoices()).toContain(`${t('menu.maskRedact')} •••••••• [x]`);
		expect(panelChoices()).toContain(
			`${t('menu.maskEnds')} •••• •••• •••• 4242`
		);
		await panelClick(t('menu.maskNone'));
		await expect.poll(() => cells('card')[0]).toBe('4242 4242 4242 4242');
		expect(edits).toEqual([
			{ pattern: 'card', option: 'mask', value: undefined }
		]);
	});
});

describe('where nothing can save the view', () => {
	renderOnce(() => show(payments));

	it('the panel keeps what applies anyway, and offers no options to save', async () => {
		await openSettings(heading('Amount'));
		const text = settingsPanel()!.textContent ?? '';
		expect(text).toContain(t('menu.color'));
		expect(text).not.toContain(t('menu.mask'));
		expect(text).not.toContain(t('columnSettings.label'));
	});
});

describe('a column of objects', () => {
	renderOnce(() =>
		show(
			[
				{ id: 1, customer: { name: 'Dan Berg', city: 'Brno' } },
				{ id: 2, customer: { name: 'Eva Kral', city: 'Graz' } }
			],
			{},
			undefined,
			{ onviewedits: () => {} }
		)
	);

	it('offers no format or text style, which can’t show a structure, but a mask', async () => {
		await openSettings(heading('Customer'));
		const names = [...settingsPanel()!.querySelectorAll('.summary .name')].map(
			(n) => n.textContent?.trim()
		);
		expect(names).not.toContain(t('menu.format'));
		expect(names).not.toContain(t('menu.text'));
		expect(names).toContain(t('menu.mask'));
	});
});

describe('where nothing can save the view', () => {
	const settingsButton = () =>
		page.getByRole('menuitemradio', { name: t('common.settings') });
	const inList = (label: string) =>
		[...sidePanel()!.querySelectorAll<HTMLButtonElement>('.pick')].find((b) =>
			b.textContent?.includes(label)
		)!;
	renderOnce(() => show(payments));

	it('a column with nothing to set has no Settings; one with its colors has them, and them alone', async () => {
		rightClick(heading('Card'));
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(settingsButton().elements()).toHaveLength(0);
		await closeMenu();
		await openSettings(heading('Amount'));
		expect(settingsPanel()!.querySelectorAll('.summary')).toHaveLength(0);
		expect(settingsPanel()!.textContent).toContain(t('menu.color'));
		expect(settingsPanel()!.textContent).not.toContain(
			t('columnSettings.label')
		);
		await userEvent.keyboard('{Escape}');
	});

	it('the list of columns opens no empty settings', async () => {
		await openSettings(heading('Amount'));
		await userEvent.click(inList('Card'), { force: true });
		expect(inList('Card').getAttribute('aria-disabled')).toBe('true');
		expect(settingsPanel()).toBeNull();
		await userEvent.click(inList('Amount'));
		await expect.poll(settingsPanel).toBeTruthy();
	});
});

it('the column of a table’s keys, which no option names, has no Settings where the view can be saved', async () => {
	await show(
		{
			brno: { name: 'Brno', open: true },
			graz: { name: 'Graz', open: false },
			wien: { name: 'Wien', open: true }
		},
		{},
		undefined,
		{ onviewedits: () => {} }
	);
	const keys = [...table().querySelectorAll('thead th')].find(
		(th) => th.getAttribute('data-key') === KEY_COLUMN
	);
	rightClick(keys!);
	await expect.element(page.getByRole('menu')).toBeVisible();
	expect(
		page.getByRole('menuitemradio', { name: t('common.settings') }).elements()
	).toHaveLength(0);
	await closeMenu();
});
