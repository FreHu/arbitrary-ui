import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '@arbitrary-ui/core/i18n/index';
import { settingsFormats, UI_LANGUAGES } from './locales';

const DATA_LOCALES = settingsFormats();

describe('the two locale lists', () => {
	it('offers Chinese for numbers and dates before the words are translated', () => {
		expect(DATA_LOCALES).toContain('zh-CN');
		expect(DATA_LOCALES).toContain('zh-TW');
		expect(DATA_LOCALES).toContain('zh-HK');
		expect(UI_LANGUAGES).not.toContain('zh-CN');
	});
	it('names as UI languages only those the bundled catalogs word', () => {
		for (const tag of UI_LANGUAGES)
			expect(LANGUAGES, tag).toContain(tag.split('-')[0]);
	});
	it('formats every data locale, translated or not', () => {
		for (const tag of DATA_LOCALES) {
			expect(
				new Intl.NumberFormat(tag).resolvedOptions().locale,
				tag
			).toBeTruthy();
			expect(
				new Intl.DateTimeFormat(tag).resolvedOptions().locale,
				tag
			).toBeTruthy();
		}
		// The local reading of a large number, from the locale alone.
		expect(
			new Intl.NumberFormat('zh-CN', {
				notation: 'compact',
				maximumFractionDigits: 1
			}).format(1234567)
		).toContain('万');
	});
});
