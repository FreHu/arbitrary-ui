// What is typed over a number or a date in the reader's way is written in the file's, all of it, or refused.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { editing } from '../document/value-edits-testing';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const field = () =>
	document.querySelector<HTMLTextAreaElement>('.rename .field');

async function click(find: () => HTMLElement | null | undefined) {
	await expect.poll(find).toBeTruthy();
	await page.elementLocator(find()!).click();
}

describe('in German', () => {
	const de = { format: { locale: 'de-DE', timeZone: 'UTC' } };
	const typeIn = async (
		text: string,
		row: number,
		column: string,
		typed: string
	) => {
		const shown = editing(text, 'a.csv', true, de);
		await click(
			() =>
				document.querySelectorAll<HTMLElement>(`.au-td[data-key="${column}"]`)[
					row
				]
		);
		await expect.poll(field).toBeTruthy();
		const hint = document.querySelector('.rename .hint')?.textContent?.trim();
		await userEvent.keyboard(`{Control>}a{/Control}${typed}{Enter}`);
		await wait(50);
		return { ...shown, hint };
	};

	it('fills an empty cell as the column writes one, where its first value doesn’t tell', async () => {
		const { host } = await typeIn('id,w\n1,1.234\n2,\n3,2.5\n', 1, 'w', '1,5');
		expect(host.text).toBe('id,w\n1,1.234\n2,1.5\n3,2.5\n');
	});
	it('fills an empty cell with a time as its column writes one', async () => {
		const Z = '2026-07-12T08:00:00Z';
		const { host } = await typeIn(
			`id,at\n1,${Z}\n2,\n`,
			1,
			'at',
			'13.7.2026 10:00'
		);
		expect(host.text).toBe(`id,at\n1,${Z}\n2,2026-07-13T10:00:00Z\n`);
	});
	it.each([
		[
			'a.json',
			'[\n  {"at": "2026-07-12T08:00:00Z", "n": 1},\n  {"at": "2026-07-14T08:00:00Z", "n": 2}\n]\n',
			'"at": "2026-07-13T10:00:00Z"'
		],
		[
			'b.json',
			'[\n  {"at": 1783843200, "n": 1},\n  {"at": 1784016000, "n": 2}\n]\n',
			'"at": 1783936800'
		],
		[
			'a.md',
			'| at | n |\n| --- | --- |\n| 2026-07-12T08:00:00Z | 1 |\n| 2026-07-14T08:00:00Z | 2 |\n',
			'| 2026-07-13T10:00:00Z |'
		]
	])(
		'adds an item to %s with a time as the others have it',
		async (name, text, holds) => {
			const { host, target } = editing(text, name, true, de);
			await click(() =>
				[...target.querySelectorAll<HTMLElement>('button')].find(
					(b) => b.textContent?.trim() === 'Add item'
				)
			);
			await expect.poll(field).toBeTruthy();
			await userEvent.keyboard('13.7.2026 10:00{Enter}');
			await expect.poll(() => host.text).toContain(holds);
		}
	);
	it('says the cell takes the file’s spelling where none tells', async () => {
		const { hint } = await typeIn(
			'id,w\n1,1.234\n2,\n3,2.345\n',
			1,
			'w',
			'1.5'
		);
		expect(hint).toMatch(/As written in the file/);
	});
	it('refuses a time a day has no room for, and says what to do', async () => {
		const { host } = await typeIn(
			'id,day\n1,2026-07-12\n2,2026-07-14\n',
			0,
			'day',
			'13.7.2026 10:00'
		);
		expect(host.text).toBe('id,day\n1,2026-07-12\n2,2026-07-14\n');
		expect(document.querySelector('.rename .problem')?.textContent).toMatch(
			/F2/
		);
	});
	it('writes a time where the value has one', async () => {
		const { host } = await typeIn(
			'id,at\n1,2026-07-12T08:00:00Z\n2,2026-07-14T08:00:00Z\n',
			0,
			'at',
			'13.7.2026 10:00'
		);
		expect(host.text).toBe(
			'id,at\n1,2026-07-13T10:00:00Z\n2,2026-07-14T08:00:00Z\n'
		);
	});
});

describe('in a column whose values have names', () => {
	const auiOptions = {
		country: {
			format: 'text' as const,
			values: { AD: 'Andorra', AE: 'United Arab Emirates', AF: 'Afghanistan' }
		}
	};
	const cells = () => [
		...document.querySelectorAll<HTMLElement>('.au-td[data-key="country"]')
	];
	const json = (...codes: (string | null)[]) =>
		`[\n${codes.map((c, n) => `  {"country": ${JSON.stringify(c)}, "n": ${n}}`).join(',\n')}\n]\n`;

	it('a name typed goes into the file as its code: over a value, in an empty cell, in a new item', async () => {
		const { host, target } = editing(json('AD', null), 'a.json', true, {
			auiOptions
		});
		await click(() => cells()[0]);
		await expect.poll(() => field()?.value).toBe('Andorra');
		await userEvent.keyboard('{Control>}a{/Control}afghanistan{Enter}');
		await expect.poll(() => host.text).toBe(json('AF', null));
		await expect.poll(() => cells()[0].textContent?.trim()).toBe('Afghanistan');
		await userEvent.keyboard('{Escape}');
		await click(() => cells()[1]);
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard(
			'{Control>}a{/Control}United Arab Emirates{Enter}'
		);
		await expect.poll(() => host.text).toBe(json('AF', 'AE'));
		await userEvent.keyboard('{Escape}');
		await click(() =>
			[...target.querySelectorAll<HTMLElement>('button')].find(
				(b) => b.textContent?.trim() === t('table.addItem')
			)
		);
		await expect.poll(field).toBeTruthy();
		await userEvent.keyboard('Andorra{Enter}');
		await expect.poll(() => host.text).toMatch(/"country": "AD"/);
	});

	it('on an object’s field too', async () => {
		const { host, target } = editing(
			'{"country": "AD", "n": 1}',
			'a.json',
			true,
			{
				auiOptions
			}
		);
		await click(() =>
			[
				...target.querySelectorAll<HTMLElement>('.au-text, .au-value, dd *')
			].find((e) => e.textContent?.trim() === 'Andorra' && !e.children.length)
		);
		await expect.poll(() => field()?.value).toBe('Andorra');
		await userEvent.keyboard('{Control>}a{/Control}Afghanistan{Enter}');
		await expect.poll(() => host.text).toBe('{"country": "AF", "n": 1}');
	});

	it('a click on its heading sorts by the names', async () => {
		editing(json('AE', 'AD', 'AF'), 'a.json', true, { auiOptions });
		const shown = () => cells().map((c) => c.textContent?.trim());
		await click(() =>
			document.querySelector<HTMLElement>(
				'.au-th[data-key="country"] .au-th-sort'
			)
		);
		await expect
			.poll(shown)
			.toEqual(['Afghanistan', 'Andorra', 'United Arab Emirates']);
	});
});
