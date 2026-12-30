import { describe, expect, it } from 'vitest';
import { show } from './table-testing';

const message = '{count, plural, one {# order} other {# orders}}';

/** Lists the colored pieces of the cell that reads `text`, as `kind text`, its braces and commas left out. */
const colored = (text: string) => {
	const cell = [...document.querySelectorAll('.au-td')].find(
		(td) => td.textContent.trim() === text
	)!;
	return [...cell.querySelectorAll('[class*="au-syntax-"]')]
		.map((s) => `${/au-syntax-(\w+)/.exec(s.className)![1]} ${s.textContent}`)
		.filter((p) => !p.startsWith('delimiter'));
};

describe('an ICU message in a cell', () => {
	it('is colored in the text font, and takes the room it takes plain', async () => {
		await show([
			{ id: 1, text: message },
			// The same length, and no ICU message.
			{ id: 2, text: message.replace('plural', 'plurai') },
			{ id: 3, text: 'Hello {name}' }
		]);
		expect(colored(message)).toEqual([
			'variable count',
			'keyword plural',
			'type one',
			'variable #',
			'type other',
			'variable #'
		]);
		expect(document.querySelector('.au-td .au-code, td pre')).toBeNull();
		const span = document.querySelector('.au-syntax-keyword')!;
		expect(getComputedStyle(span).fontFamily).toBe(
			getComputedStyle(document.querySelector('.au-td .au-text')!).fontFamily
		);
		const heights = [...document.querySelectorAll('tbody tr')].map((r) =>
			Math.round(r.getBoundingClientRect().height)
		);
		expect(heights[0]).toBe(heights[1]);
		// Plain placeholders could be anything here.
		expect(colored('Hello {name}')).toEqual([]);
	});

	it('is colored down to a plain placeholder among translations', async () => {
		await show({
			en: { hello: 'Hello {name}', bye: 'Goodbye' },
			fr: { hello: 'Bonjour {name}', bye: 'Au revoir' }
		});
		expect(colored('Bonjour {name}')).toEqual(['variable name']);
		expect(colored('Goodbye')).toEqual([]);
	});

	it('is colored among translations whose key has a description', async () => {
		await show(
			{ en: { hello: 'Hello {name}' }, fr: { hello: 'Bonjour {name}' } },
			{ hello: { description: 'Greets the reader by name.' } }
		);
		expect(colored('Bonjour {name}')).toEqual(['variable name']);
	});

	it('is colored where the options name the language, its hidden characters marked', async () => {
		const zwsp = String.fromCodePoint(0x200b);
		await show(
			[
				{ id: 1, text: `Hi ${zwsp}{name}` },
				{ id: 2, text: 'Bye {name}' }
			],
			{
				text: { language: 'icu' }
			}
		);
		expect(colored('Bye {name}')).toEqual(['variable name']);
		expect(document.querySelectorAll('.au-hidden-char')).toHaveLength(1);
	});
});
