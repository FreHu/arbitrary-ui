import { EDITING_KEY } from '@arbitrary-ui/viewer/render/edit-mode.svelte.ts';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { listEntries } from '#web/workspace/store.ts';
import { writeFile, writeFiles } from '#web/workspace/opfs-testing.ts';
import { EditorView } from '@codemirror/view';
import { openFiles } from './open-files-testing';
import {
	fromMore,
	rightClick
} from '@arbitrary-ui/viewer/render/table-testing';
import {
	NOTHING_KEPT,
	openApp,
	goBackTo,
	pasteText,
	printedName,
	sortByName,
	rememberFolder,
	forgetTile
} from './page-testing';

/*
 * Values changed in the app’s preview: saved, asked about, and written beside what other programs write.
 */

describe('values changed in the preview', () => {
	const STOCK = 'sku,price\nA-1,10.50\nB-2,20.00\n';
	const held = async (name: string) => {
		const dir = await (
			await navigator.storage.getDirectory()
		).getDirectoryHandle('page-spec');
		return (await (await dir.getFileHandle(name)).getFile()).text();
	};
	const onDisk = () => held('stock.csv');
	const price = (row: number) =>
		document.querySelectorAll<HTMLElement>(
			'.au-table tbody .au-td[data-key="price"]'
		)[row];

	/** Has the browser refuse to save stock.csv, as Chrome does in a hidden home folder; finds the message about it. */
	function refuseSaving() {
		const refused = vi
			.spyOn(FileSystemFileHandle.prototype, 'createWritable')
			.mockRejectedValue(new DOMException('no', 'SecurityError'));
		onTestFinished(() => refused.mockRestore());
		// One stays for a while after the test that made it.
		for (const old of document.querySelectorAll('.au-toast')) old.remove();
		return page.getByText(t('files.editBlocked', { name: 'stock.csv' }));
	}

	/** Opens stock.csv from its folder, its table shown; gives the field a price opens as. */
	async function openStock() {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp({ folder: 'page-spec' }, NOTHING_KEPT);
		await page.getByRole('link', { name: 'stock.csv' }).click();
		await expect.element(page.getByText('B-2')).toBeVisible();
		return page.getByRole('textbox', {
			name: t('table.editCell', { column: 'Price' })
		});
	}

	/** Answers the question about stock.csv's unsaved changes with the button `name`. */
	const answer = (name: string) =>
		page
			.getByRole('dialog', {
				name: t('app.saveFirstTitle', { file: 'stock.csv' })
			})
			.getByRole('button', { name, exact: true })
			.click();

	/** Turns Edit on and writes `value` over the first price, in the field openStock gives. */
	async function changeFirst(
		field: Awaited<ReturnType<typeof openStock>>,
		value: string
	) {
		await page
			.getByRole('button', { name: t('document.edit'), exact: true })
			.click();
		price(0).click();
		await userEvent.fill(field, value);
		await userEvent.keyboard('{Enter}');
	}

	/** Answers the question with Save: the first price is in the file, and the city that was to open shows. */
	async function savesFirst() {
		await answer(t('common.save'));
		await expect.element(page.getByText('Brno')).toBeVisible();
		expect(await onDisk()).toBe(STOCK.replace('10.50', '11.25'));
	}

	it('change the text, unsaved until Save writes the file; Ctrl+Z takes the last one back', async () => {
		const field = await openStock();
		await changeFirst(field, '11.255');
		await expect
			.element(
				page.getByRole('button', { name: t('common.save'), exact: true })
			)
			.toBeEnabled();
		expect(await onDisk()).toBe(STOCK);
		// The next change goes by the text as changed, one character longer: read at once, or it
		// would be refused as typed over.
		await userEvent.keyboard('{Enter}');
		await userEvent.fill(field, '21.00');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => price(1)?.textContent?.trim()).toBe('21.00');
		await userEvent.keyboard('{Control>}z{/Control}');
		await expect.poll(() => price(1)?.textContent?.trim()).toBe('20.00');
		await userEvent.keyboard('{Control>}s{/Control}');
		await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.255'));
	});

	it('are saved before files compared from Files are read', async () => {
		await rememberFolder({
			'stock.csv': STOCK,
			'then.csv': STOCK.replace('10.50', '9.00')
		});
		await openApp(
			{ folder: 'page-spec', layout: 'side', panes: 'files,preview' },
			NOTHING_KEPT
		);
		await page.getByRole('link', { name: 'stock.csv' }).click();
		await expect.element(page.getByText('B-2').first()).toBeVisible();
		await changeFirst(
			page.getByRole('textbox', {
				name: t('table.editCell', { column: 'Price' })
			}),
			'11.25'
		);
		const files = document.querySelector('.files-pane')!;
		await fromMore(t('table.selectItems'), files);
		await userEvent.keyboard('{ArrowDown} {Shift>}{ArrowDown}{/Shift}');
		await page
			.getByRole('button', { name: t('folders.compare'), exact: true })
			.click();
		await answer(t('common.save'));
		await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.25'));
		const shown = () =>
			document.querySelector('section:not(.files-pane) .au-table')?.textContent;
		await expect.poll(shown).toContain('9.00');
		expect(shown()).toContain('11.25');
	});

	it('are asked about before a pasted text takes the file’s place', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		pasteText('[{"city":"Brno"}]');
		await answer(t('common.cancel'));
		await expect.element(page.getByText('B-2')).toBeVisible();
		expect(await onDisk()).toBe(STOCK);
		pasteText('[{"city":"Brno"}]');
		await savesFirst();
	});

	it('are asked about before Forget, Start over, and by the browser before a reload', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		const leaving = new Event('beforeunload', { cancelable: true });
		dispatchEvent(leaving);
		expect(leaving.defaultPrevented).toBe(true);

		await page.getByRole('button', { name: t('common.settings') }).click();
		const startOver = { name: t('settings.startOver'), exact: true };
		await page.getByRole('button', startOver).click();
		await page
			.getByRole('dialog', startOver)
			.getByRole('button', startOver)
			.click();
		await answer(t('common.cancel'));
		// Nothing is forgotten yet.
		expect((await listEntries()).map((e) => e.name)).toEqual(['page-spec']);

		await page.getByRole('button', { name: t('common.settings') }).click();
		await forgetTile('page-spec');
		await answer(t('common.cancel'));
		expect(await listEntries()).toHaveLength(1);
		await expect.element(page.getByText('B-2')).toBeVisible();
		await forgetTile('page-spec');
		await answer(t('common.save'));
		await expect.poll(listEntries).toEqual([]);
		expect(await onDisk()).toBe(STOCK.replace('10.50', '11.25'));
		await expect.poll(() => page.getByText('B-2').query()).toBeNull();
	});

	describe('typed in a field still open', () => {
		/** Tells whether the browser would ask before the tab closes or reloads. */
		const asksToClose = () => {
			const leaving = new Event('beforeunload', { cancelable: true });
			dispatchEvent(leaving);
			return leaving.defaultPrevented;
		};
		const editOn = () =>
			page
				.getByRole('button', { name: t('document.edit'), exact: true })
				.click();

		/** Opens the file `name` holding `text`, Edit on already. */
		async function openEditing(name: string, text: string, width?: number) {
			await rememberFolder({ [name]: text });
			await openApp(
				{ folder: 'page-spec', file: name },
				{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' },
				width
			);
		}

		/** Opens the field of the first price, with `typed` in it. */
		async function typeFirst(typed: string) {
			const field = await openStock();
			await editOn();
			price(0).click();
			await userEvent.fill(field, typed);
			return field;
		}

		it('have the browser ask before the tab closes, once something is changed there', async () => {
			const field = await typeFirst('10.50');
			expect(asksToClose()).toBe(false);
			await userEvent.fill(field, '11.25');
			expect(asksToClose()).toBe(true);
			await userEvent.keyboard('{Escape}');
			expect(asksToClose()).toBe(false);
		});

		it.each([
			['a column’s new name', t('table.renameColumn'), t('formula.nameLabel')],
			['a new column’s name', t('table.addColumnAfter'), t('formula.nameLabel')]
		])('have the browser ask: %s', async (_, command, label) => {
			await openStock();
			await editOn();
			await rightClick(price(0));
			await page.getByRole('menuitemradio', { name: command }).click();
			const field = page.getByRole('textbox', { name: label });
			await expect.element(field).toHaveFocus();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('Cost');
			expect(asksToClose()).toBe(true);
		});

		it('have the browser ask: a new item’s first value', async () => {
			await openStock();
			await editOn();
			await page.getByRole('button', { name: t('table.addItem') }).click();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('C-3');
			expect(asksToClose()).toBe(true);
		});

		it.each([
			['a paragraph', 'Some words.'],
			['a heading', 'Trip'],
			['a list', 'Milk'],
			['front matter', 'Oslo']
		])('have the browser ask: %s', async (_, text) => {
			await openEditing(
				'notes.md',
				'---\ncity: Oslo\n---\n\n# Trip\n\nSome words.\n\n- Milk\n- Bread\n'
			);
			const shown = page
				.elementLocator(document.body)
				.getByText(text, { exact: true });
			await shown.first().click();
			await expect
				.poll(() => document.activeElement?.closest('.au-prose-field'))
				.toBeTruthy();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('x');
			expect(asksToClose()).toBe(true);
		});

		it('have the browser ask: a value outside a table', async () => {
			await openEditing('trip.json', '{"city":"Oslo","days":3}');
			await page.getByText('Oslo', { exact: true }).click();
			expect(asksToClose()).toBe(false);
			await userEvent.keyboard('Brno');
			expect(asksToClose()).toBe(true);
		});

		it('is written and asked about before a pasted text takes the file’s place', async () => {
			await typeFirst('11.25');
			pasteText('[{"city":"Brno"}]');
			await answer(t('common.cancel'));
			await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
			expect(await onDisk()).toBe(STOCK);
			pasteText('[{"city":"Brno"}]');
			await savesFirst();
		});

		it('is asked about before files picked open', async () => {
			await typeFirst('11.25');
			openFiles({ 'other.csv': 'city\nBrno\nOslo\n' });
			await savesFirst();
		});

		it('is a side of the comparison Compare with… makes', async () => {
			const field = await openStock();
			await editOn();
			await page
				.getByRole('button', { name: t('app.compareWith'), exact: true })
				.click();
			price(0).click();
			await userEvent.fill(field, '11.25');
			pasteText(STOCK.replace('20.00', '9.00'));
			await answer(t('common.save'));
			const shown = () => document.querySelector('.au-table')?.textContent;
			await expect.poll(shown).toContain('9.00');
			expect(shown()).toContain('11.25');
		});

		describe('is saved by Ctrl+S', () => {
			const save = () => userEvent.keyboard('{Control>}s{/Control}');
			const inField = () =>
				!!document.activeElement?.closest('.au-prose-field');
			/** Opens notes.md holding `text`, the field of the element that reads `click` open. */
			async function typeIn(text: string, click: string) {
				await openEditing('notes.md', text);
				await page.getByText(click, { exact: true }).click();
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('{Control>}{End}{/Control}');
			}
			const notes = () => held('notes.md');

			it('from a cell, which closes, the keyboard on it; the browser’s own Save stays shut', async () => {
				const field = await typeFirst('11.25');
				const kept = vi.fn((e: KeyboardEvent) => e.defaultPrevented);
				addEventListener('keydown', kept);
				onTestFinished(() => removeEventListener('keydown', kept));
				await save();
				await expect.poll(onDisk).toBe(STOCK.replace('10.50', '11.25'));
				expect(field.query()).toBeNull();
				expect(kept.mock.results.at(-1)?.value).toBe(true);
				await expect.poll(asksToClose).toBe(false);
				await userEvent.keyboard('{ArrowDown}{Enter}');
				await expect.element(field).toHaveValue('20.00');
			});

			it.each([
				['a paragraph', 'Some words.\n\nMore.\n', 'Some words.'],
				['a list', '- Milk\n- Bread\n', 'Bread'],
				['a list, with Windows line ends', '- Milk\r\n- Bread\r\n', 'Bread']
			])('from %s, typed on after it', async (_, text, click) => {
				await typeIn(text, click);
				await userEvent.keyboard(' One');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One`));
				await expect.poll(asksToClose).toBe(false);
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard(' two');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One two`));
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('{Backspace}{Escape}');
				await save();
				await expect.poll(notes).toBe(text.replace(click, `${click} One tw`));
			});

			it('from text that became two paragraphs, typed on in the second', async () => {
				await typeIn('Some words.\n\nMore.\n', 'Some words.');
				await userEvent.keyboard('{Enter}{Enter}Next');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext\n\nMore.\n');
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard(' one');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext one\n\nMore.\n');
			});

			it('from a new element, typed on after it', async () => {
				await openEditing('notes.md', 'Some words.\n');
				await expect.element(page.getByText('Some words.')).toBeVisible();
				document
					.querySelectorAll<HTMLElement>('.au-prose-insert button')[1]
					.click();
				await expect.poll(inField).toBe(true);
				await userEvent.keyboard('Next');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext\n');
				await userEvent.keyboard(' one');
				await save();
				await expect.poll(notes).toBe('Some words.\n\nNext one\n');
			});

			it('from front matter, typed on after it', async () => {
				await typeIn('---\ncity: Oslo\n---\n\nSome words.\n', 'Oslo');
				await userEvent.keyboard('{End} N');
				await save();
				await expect.poll(notes).toContain('city: Oslo N\n---');
				await userEvent.keyboard('O');
				await save();
				await expect.poll(notes).toContain('city: Oslo NO\n---');
				await expect
					.poll(() => page.getByText(t('value.markdownEditChanged')).query())
					.toBeNull();
			});

			it('not where the file can’t take it: the field stays, saying why, and nothing is saved', async () => {
				await typeIn('Some words.\n\nMore.\n', 'Some words.');
				await userEvent.keyboard('{Enter}{Enter}<!-- open');
				await save();
				await expect
					.element(page.getByText(t('value.markdownEditBroke')))
					.toBeVisible();
				expect(await notes()).toBe('Some words.\n\nMore.\n');
				expect(asksToClose()).toBe(true);
			});
		});

		it('is asked about before Back shows another file', async () => {
			await typeFirst('11.25');
			await writeFile(
				await (
					await navigator.storage.getDirectory()
				).getDirectoryHandle('page-spec'),
				'other.csv',
				'city\nBrno\nOslo\n'
			);
			goBackTo({ folder: 'page-spec', file: 'other.csv' });
			await answer(t('app.saveFirstNot'));
			await expect.element(page.getByText('Brno')).toBeVisible();
			expect(await onDisk()).toBe(STOCK);
		});

		it('is asked about where the file can’t take it, its field staying open', async () => {
			await openEditing('stock.md', 'Some words.\n\nMore.\n');
			await page.getByText('Some words.', { exact: true }).click();
			await expect
				.poll(() => document.activeElement?.closest('.au-prose-field'))
				.toBeTruthy();
			await userEvent.keyboard('{Control>}{Home}{/Control}<!-- ');
			pasteText('[{"city":"Brno"}]');
			const asks = page.getByRole('dialog', {
				name: t('app.saveFirstTitle', { file: 'stock.md' })
			});
			await asks
				.getByRole('button', { name: t('common.save'), exact: true })
				.click();
			await expect.element(asks).not.toBeInTheDocument();
			expect(page.getByText('Brno').query()).toBeNull();
			expect(asksToClose()).toBe(true);
		});

		it('is written where Back only takes its pane off a phone', async () => {
			await openEditing('stock.csv', STOCK, 390);
			await expect.poll(() => price(0)).toBeTruthy();
			price(0).click();
			await userEvent.keyboard('11.25');
			goBackTo({ folder: 'page-spec' });
			await expect
				.element(page.getByRole('link', { name: 'stock.csv' }))
				.toBeVisible();
			expect(asksToClose()).toBe(true);
			await page.getByRole('link', { name: 'stock.csv' }).click();
			await expect.poll(() => price(0)?.textContent.trim()).toBe('11.25');
		});
	});

	it('stay where a text is pasted on a cell the keyboard is on, with a word on how', async () => {
		await changeFirst(await openStock(), '11.25');
		await expect.poll(() => price(0).textContent.trim()).toBe('11.25');
		const clipboardData = new DataTransfer();
		clipboardData.setData('text/plain', '1\t2');
		document.activeElement!.dispatchEvent(
			new ClipboardEvent('paste', {
				clipboardData,
				bubbles: true,
				cancelable: true
			})
		);
		await expect
			.element(page.getByText(t('app.pasteWhileEditing')))
			.toBeVisible();
		await expect.element(page.getByText('B-2')).toBeVisible();
	});

	it('leave the page where it is on a phone, as Save comes up', async () => {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp(
			{ folder: 'page-spec', file: 'stock.csv' },
			{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' },
			390
		);
		await expect.poll(() => price(0)).toBeTruthy();
		const top = () => price(1).getBoundingClientRect().top;
		const was = top();
		price(0).click();
		await userEvent.keyboard('11.25{Enter}');
		await expect
			.element(
				page.getByRole('button', { name: t('common.save'), exact: true })
			)
			.toBeVisible();
		expect(top()).toBe(was);
	});

	it('start only with Edit on, which says so for a file the browser won’t save', async () => {
		const field = await openStock();
		const said = refuseSaving();
		await page.elementLocator(price(0)).dblClick();
		await new Promise((r) => setTimeout(r, 100));
		expect(field.query()).toBeNull();
		expect(said.query()).toBeNull();
		await page
			.getByRole('button', {
				name: t('document.edit'),
				exact: true
			})
			.click();
		await expect.element(said).toBeVisible();
	});

	it('keep to one mode over files, visits and tabs; the pencil dims where nothing can be changed', async () => {
		await openApp({}, NOTHING_KEPT);
		const edit = page.getByRole('button', {
			name: t('document.edit'),
			exact: true
		});
		const tip = () => (edit.element() as HTMLElement).dataset.tooltip;
		const isOn = () => edit.query()?.getAttribute('aria-pressed');
		openFiles({ 'a.json': '[{"x":1}]' });
		await expect.element(edit).toBeVisible();
		await edit.click();
		await expect.poll(isOn).toBe('true');
		openFiles({ 'a.json': '[{"x":1}]', 'b.json': '[{"x":2}]' });
		await expect
			.poll(tip)
			.toBe(t('document.editBlockedOn', { why: 'comparison' }));
		openFiles({ 'c.yaml': 'x: 3\n' });
		await expect.poll(tip).toBe(t('document.editBlockedOn', { why: 'format' }));
		openFiles({ 'd.json': '[{"x":4}]' });
		await expect.poll(tip).toBe(t('document.editTitle'));
		await expect.poll(() => document.querySelector('.au-editing')).toBeTruthy();
		expect(localStorage.getItem(EDITING_KEY)).toBe('on');

		// Another tab turns it off.
		localStorage.setItem(EDITING_KEY, 'off');
		dispatchEvent(new StorageEvent('storage', { key: EDITING_KEY }));
		await expect.poll(isOn).toBe('false');
		await expect.poll(() => document.querySelector('.au-editing')).toBeNull();
	});

	it('aren’t those of JSON lines: Save would write over lines added since the file was read', async () => {
		await openApp({}, NOTHING_KEPT);
		const edit = page.getByRole('button', {
			name: t('document.edit'),
			exact: true
		});
		openFiles({ 'a.json': '[{"x":1}]' });
		await expect.element(edit).toBeVisible();
		await edit.click();
		openFiles({
			'runs.ndjson': '{"id":1,"city":"Brno"}\n{"id":2,"city":"Oslo"}\n'
		});
		const city = () =>
			document.querySelector<HTMLElement>(
				'.au-table tbody .au-td[data-key="city"]'
			);
		await expect.poll(city).toBeTruthy();
		await expect
			.poll(() => (edit.element() as HTMLElement).dataset.tooltip)
			.toBe(t('document.editBlockedOn', { why: 'format' }));
		city()!.click();
		await expect
			.poll(
				() => [...document.querySelectorAll('.au-tooltip')].at(-1)?.textContent
			)
			.toBe(t('table.editFormat'));
		expect(document.querySelector('.rename .field')).toBeNull();
	});

	it('go on where the last visit left them, and say at the first change that the browser won’t save', async () => {
		await rememberFolder({ 'stock.csv': STOCK });
		await openApp(
			{ folder: 'page-spec', file: 'stock.csv' },
			{ ...NOTHING_KEPT, [EDITING_KEY]: 'on' }
		);
		const said = refuseSaving();
		await expect.poll(() => price(0)).toBeTruthy();
		price(0).click();
		await expect
			.element(
				page.getByRole('textbox', {
					name: t('table.editCell', { column: 'Price' })
				})
			)
			.toHaveFocus();
		expect(said.query()).toBeNull();
		await userEvent.keyboard('16.50{Enter}');
		await expect.poll(() => price(0)?.textContent?.trim()).toBe('16.50');
		await expect.element(said).toBeVisible();
	});
});

describe('files beside the data that another program writes meanwhile', () => {
	const ORDERS = '[{"id":2,"name":"Bo"},{"id":1,"name":"Ann"}]';
	const folder = async () =>
		(await navigator.storage.getDirectory()).getDirectoryHandle('page-spec');
	const onDisk = async (name: string) =>
		JSON.parse(
			await (
				await (await (await folder()).getFileHandle(name)).getFile()
			).text()
		) as unknown;

	/** Finds the editor of the tab on show. */
	const editor = () => {
		const tab = document.querySelector('[role=tab][aria-selected=true]');
		return EditorView.findFromDOM(
			document
				.getElementById(tab?.getAttribute('aria-controls') ?? '')!
				.querySelector<HTMLElement>('.cm-editor')!
		)!;
	};

	/** Keeps the options' tab as the one the editor shows. */
	const OPTIONS_TAB = { ...NOTHING_KEPT, 'arbitrary-ui:tab': 'aui' };

	/** Opens orders.json among `files`, sorts it by name, has `write` change the folder, and saves the view. */
	async function saveSortOver(
		files: Record<string, string>,
		write: Record<string, string>
	) {
		await rememberFolder({ 'orders.json': ORDERS, ...files });
		await openApp({ folder: 'page-spec', file: 'orders.json' }, NOTHING_KEPT);
		await sortByName();
		const save = page.getByRole('button', {
			name: t('app.saveViewUnsaved'),
			exact: true
		});
		await expect.element(save).toBeVisible();
		await writeFiles(await folder(), write);
		await save.click();
	}

	it('Save view keeps what was written into the aui file since it was read', async () => {
		await saveSortOver(
			{ 'orders.aui.json': '{"id": {"label": "No."}}' },
			{
				'orders.aui.json':
					'{"id": {"label": "No."}, "status": {"label": "State"}}'
			}
		);
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({
				id: { label: 'No.' },
				status: { label: 'State' },
				$: { sort: [{ by: 'name', dir: 'asc' }] }
			});
	});

	it('Save view keeps what was written into the folder’s aui.json, and finds its entry where it moved to', async () => {
		const orders = (dir: string) => ({
			$: {
				match: 'orders*',
				sort: [{ by: dir === 'desc' ? 'id' : 'name', dir }]
			}
		});
		const refunds = { $: { match: 'refunds*' }, id: { label: 'Refund' } };
		await saveSortOver(
			{ 'aui.json': JSON.stringify({ $: { files: [orders('desc')] } }) },
			{
				'aui.json': JSON.stringify({ $: { files: [refunds, orders('desc')] } })
			}
		);
		await expect
			.poll(() => onDisk('aui.json'))
			.toEqual({ $: { files: [refunds, orders('asc')] } });
	});

	it('text typed in the options tab isn’t written over what changed on disk: the reader picks which stays', async () => {
		await rememberFolder({
			'orders.json': ORDERS,
			'orders.aui.json': '{}'
		});
		await openApp(
			{ folder: 'page-spec', file: 'orders.json', panes: 'preview,editor' },
			OPTIONS_TAB
		);
		const type = (text: string) =>
			editor().dispatch({
				changes: { from: 0, to: editor().state.doc.length, insert: text }
			});
		await expect.poll(() => editor().state.doc.toString()).toBe('{}');
		const theirs = '{"id": {"label": "Theirs"}}';
		await writeFiles(await folder(), { 'orders.aui.json': theirs });
		type('{"id": {"label": "Mine"}}');
		const said = page.getByText(
			t('app.conflictBeside', { name: 'orders.aui.json' })
		);
		await expect.element(said).toBeVisible();
		expect(await onDisk('orders.aui.json')).toEqual(JSON.parse(theirs));
		await page.getByRole('button', { name: t('app.loadFromDisk') }).click();
		await expect.poll(() => editor().state.doc.toString()).toBe(theirs);
		expect(said.query()).toBeNull();

		await writeFiles(await folder(), { 'orders.aui.json': '{}' });
		type('{"id": {"label": "Mine"}}');
		await page.getByRole('button', { name: t('app.keepMine') }).click();
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({ id: { label: 'Mine' } });
		expect(said.query()).toBeNull();
	});

	it('options typed just before another file opens are written', async () => {
		await rememberFolder({
			'orders.json': ORDERS,
			'orders.aui.json': '{}',
			'other.json': '[{"id":9}]'
		});
		await openApp(
			{ folder: 'page-spec', file: 'orders.json', panes: 'preview,editor' },
			OPTIONS_TAB
		);
		await expect.poll(() => editor().state.doc.toString()).toBe('{}');
		editor().dispatch({
			changes: { from: 0, to: 2, insert: '{"id": {"label": "Typed"}}' }
		});
		goBackTo({ folder: 'page-spec', file: 'other.json' });
		await expect.poll(printedName).toBe('other.json');
		await expect
			.poll(() => onDisk('orders.aui.json'))
			.toEqual({ id: { label: 'Typed' } });
	});
});
