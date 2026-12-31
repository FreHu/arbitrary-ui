import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { decodeBytes } from '@arbitrary-ui/core/input/text-in';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import EncodingNotice from './EncodingNotice.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

/** Holds Czech in Windows-1250, encoded from that encoding's own decoding table. */
function cp1250(text: string): Uint8Array {
	const table = new TextDecoder('windows-1250').decode(
		Uint8Array.from({ length: 256 }, (_, i) => i)
	);
	return Uint8Array.from([...text], (c) => table.indexOf(c));
}

describe('a file that is not UTF-8', () => {
	it('says what it was guessed to be, shows the line a wrong guess garbles most, offers the rest', async () => {
		const bytes = cp1250(
			'datum;protistrana;částka\n2026-09-01;Žluťoučký kůň s.r.o.;-1250,00\n'
		);
		const picked: string[] = [];
		await render(EncodingNotice, {
			files: [
				{
					name: 'vypis.csv',
					bytes,
					decoded: decodeBytes(bytes)
				}
			],
			saving: true,
			onpick: (name: string, encoding: string) =>
				picked.push(`${name} ${encoding}`)
		});
		const select = page.getByRole('combobox', { name: /vypis\.csv/ });
		await expect.element(select).toHaveValue('windows-1250');
		await expect
			.element(page.getByText('2026-09-01;Žluťoučký kůň s.r.o.;-1250,00'))
			.toBeVisible();
		await expect.element(page.getByText(t('encoding.savesAs'))).toBeVisible();

		await select.selectOptions('iso-8859-2');
		expect(picked).toEqual(['vypis.csv iso-8859-2']);
	});
});
