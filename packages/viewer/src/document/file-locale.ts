// Offers the locale a file writes its numbers and dates in (the `sourceLocale` option), each with an example, for the
// menu beside Save view.
import { displayName } from '@arbitrary-ui/core/i18n/intl';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import type { MenuItem } from '../render/menu';
import { SOURCE_LOCALES } from '../locales';
import type { DocumentRead } from './read';
import {
	optionsBefore,
	type ChoiceBase,
	type ViewChoices
} from './view-choices.svelte';

/** Holds the file's locale as it is stated, and states another; undefined works it out from the file. */
export interface FileLocale {
	current: string | undefined;
	set: (locale: string | undefined) => void;
}

/**
 * Gives how the locale of the document `read` is stated, by the files' options and the reader's choices over them;
 * undefined for one with no text whose numbers and dates it says anything of.
 */
export function fileLocaleOf(
	read: DocumentRead,
	base: ChoiceBase,
	choices: ViewChoices
): FileLocale | undefined {
	if (!read.hasValue || read.fromBytes || read.readFrom === undefined)
		return undefined;
	if (typeof read.value !== 'object' || read.token) return undefined;
	const chosen = choices.chosen([], 'sourceLocale', { exact: true });
	const written = optionsBefore(base, [])?.sourceLocale;
	return {
		current: chosen === undefined ? written : (chosen ?? undefined),
		set: (locale) =>
			choices.set(
				[],
				'sourceLocale',
				// What the file says needs no choice; nothing stated takes off what it says.
				locale === written ? undefined : (locale ?? null),
				{ exact: true }
			)
	};
}

/** Writes a number and a day as a locale does: `1.420,50 · 15.3.2024`. */
export function localeExample(locale: string): string {
	const number = new Intl.NumberFormat(locale, {
		minimumFractionDigits: 2,
		useGrouping: 'always',
		numberingSystem: 'latn'
	}).format(1420.5);
	const day = new Intl.DateTimeFormat(locale, {
		calendar: 'gregory',
		numberingSystem: 'latn',
		timeZone: 'UTC'
	}).format(Date.UTC(2024, 2, 15));
	return `${number} · ${day}`;
}

/** Builds the group of the menu that picks it: worked out from the file, or one of the locales by name. */
export function fileLocaleItem({ current, set }: FileLocale): MenuItem {
	const tags = [
		...new Set<string>([...SOURCE_LOCALES, ...(current ? [current] : [])])
	];
	const languageOf = (tag: string) => new Intl.Locale(tag).language;
	const named = tags.map((tag) => {
		const language = languageOf(tag);
		const name = displayName(uiLanguage(), 'language', language) ?? tag;
		const { region } = new Intl.Locale(tag);
		// The region only where it tells two apart: the menu is narrow, and the example says the rest.
		const several = tags.filter((o) => languageOf(o) === language).length > 1;
		return { tag, label: several && region ? `${name} (${region})` : name };
	});
	named.sort((a, b) => a.label.localeCompare(b.label, uiLanguage()));
	return {
		group: t('app.fileLocale'),
		key: 'file-locale',
		items: [
			{
				label: t('app.fileLocaleGuessed'),
				checked: current === undefined,
				onclick: () => set(undefined)
			},
			...named.map(({ tag, label }) => ({
				label,
				note: localeExample(tag),
				checked: tag === current,
				onclick: () => set(tag)
			}))
		]
	};
}
