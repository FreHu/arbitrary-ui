// A list under a field, taller than it shows: the line the arrows are on stays in its view.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import FormatPicker from './FormatPicker.svelte';
import CodeLanguage from './markdown/CodeLanguage.svelte';
import './layout.css';

const languages = Array.from({ length: 60 }, (_, i) => `lang-${i}`);

/** Gives the chosen line's text, where it shows whole inside its list. */
function chosenInView() {
	const list = document.querySelector('[role="listbox"]');
	const line = list?.querySelector('[aria-selected="true"]');
	if (!list || !line) return undefined;
	const frame = list.getBoundingClientRect();
	const { top, bottom } = line.getBoundingClientRect();
	return top >= frame.top - 1 && bottom <= frame.bottom + 1
		? line.textContent?.trim()
		: `${line.textContent?.trim()} out of sight`;
}

const chosen = () => expect.poll(chosenInView, { timeout: 2000 });

async function open(lang: string) {
	await render(CodeLanguage, {
		lang,
		label: 'Language',
		languages,
		onwrite: () => {},
		ondone: () => {}
	});
	await userEvent.click(page.getByRole('combobox', { name: 'Language' }));
}

describe('a list under a field', () => {
	it('opens showing the line it is on', async () => {
		await open('lang-50');
		await chosen().toBe('lang-50');
	});

	it('follows the arrows, round its ends too', async () => {
		await open('lang-0');
		await chosen().toBe('lang-0');
		await userEvent.keyboard('{ArrowUp}');
		await chosen().toBe('lang-59');
		await userEvent.keyboard('{ArrowDown}');
		await chosen().toBe('lang-0');
		await userEvent.keyboard('{ArrowDown>20/}');
		await chosen().toBe('lang-20');
	});
});

describe('the list of formats, in a popup', () => {
	it('opens showing the file’s format', async () => {
		const formats = ['de-DE', 'en-US', 'fr-FR', 'it-IT', 'ja-JP', 'ko-KR']
			.concat(['nl-NL', 'pl-PL', 'pt-BR', 'sk-SK', 'sv-SE', 'tr-TR', 'zh-CN'])
			.concat(['cs-CZ', 'da-DK', 'fi-FI', 'hu-HU', 'nb-NO', 'ro-RO', 'uk-UA']);
		await render(FormatPicker, {
			x: 10,
			y: 10,
			label: 'Format',
			none: 'None',
			formats,
			current: 'uk-UA',
			onpick: () => {},
			onclose: () => {}
		});
		await chosen().toContain('Ukrainian');
		await chosen().not.toContain('out of sight');
	});
});
