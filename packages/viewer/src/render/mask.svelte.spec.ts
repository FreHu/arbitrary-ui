import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { REDACTED } from '@arbitrary-ui/core/infer/values/mask';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import Preview from './Preview.svelte';
import { renderView, show } from './table-testing';

const customers = Array.from({ length: 30 }, (_, i) => ({
	name: `Customer ${i}`,
	iban: `CZ65 0800 0000 1920 0014 54${String(i).padStart(2, '0')}`
}));

const rows = () =>
	[...document.querySelectorAll('.au-table tbody tr')].map((r) =>
		r.textContent?.trim()
	);

describe('a masked column', () => {
	it('shows only the mask, and search can’t find what it hides', async () => {
		await show(customers, { iban: { mask: 'redact' } });
		const table = document.querySelector('.au-table')!;
		expect(table.textContent).not.toContain('CZ65');
		expect(
			table.querySelectorAll('.au-td[data-key="iban"]')[0].textContent?.trim()
		).toBe(REDACTED);
		await page.getByRole('button', { name: 'Search items' }).click();
		await userEvent.keyboard('1920');
		await expect
			.poll(rows)
			.toEqual([expect.stringMatching(/^No matches\s*Clear search$/)]);
		// The mask's own text is what it searches.
		await userEvent.keyboard(`{Control>}a{/Control}${REDACTED}`);
		await expect.poll(() => rows()[0]).toContain('Customer 0');
		await expect
			.poll(() => document.body.textContent)
			.toContain(t('find.masked'));
	});
});

describe('a document a mask on "$" hides whole', () => {
	const people = [
		{ name: 'Ann', email: 'ann.secret@x.cz' },
		{ name: 'Bob', email: 'bob@x.cz' }
	];
	const mask = { $: { mask: 'redact' } } as const;
	const shown = () => document.querySelector('.au-doc')?.textContent ?? '';

	it.each<[string, unknown, AuiOptions]>([
		['a list', people, mask],
		['an object', { people, count: 2 }, mask],
		[
			'a file read as markdown',
			parseMarkdown('# Of Ann\n\nann.secret@x.cz\n'),
			mask
		],
		[
			'a selected part',
			{ people },
			{ $: { mask: 'redact', select: '$.people' } }
		],
		[
			'several matches',
			{ people },
			{ $: { mask: 'redact', select: '$.people[?@.name]' } }
		],
		[
			'files compared, one of them masked',
			{ a: people, b: people },
			{ $: { view: 'diff' }, '$[]': mask.$ }
		]
	])('shows nothing of %s', async (_, value, auiOptions) => {
		await renderView(Preview, { value, auiOptions });
		await expect.poll(shown).toContain(REDACTED);
		expect(document.body.textContent).not.toMatch(/Ann|secret|Bob/);
	});

	it('shows nothing of a block, a table or a text masked whole', async () => {
		const value = parseMarkdown(
			'By Ann\n\n| name |\n| - |\n| Ann |\n\n```json\n[{"name":"Ann"},{"name":"Bob"}]\n```\n\nThe end.\n'
		);
		await renderView(Preview, {
			value,
			auiOptions: {
				'$.blocks[0]': { mask: 'redact' },
				'$.blocks[1]': { mask: 'redact' },
				'$.blocks[2]': { mask: 'redact' }
			}
		});
		await expect.poll(shown).toContain('The end.');
		expect(document.body.textContent).not.toMatch(/Ann|Bob/);
	});
});

describe('a mask of the document’s own aui file that hides nothing', () => {
	const said = () =>
		[...document.querySelectorAll('.au-mask-unused')].map((e) =>
			e.textContent?.trim()
		);
	const people = [{ email: 'a@x.cz' }, { email: 'b@x.cz' }];

	it('is named above the document, with the closest field, and told to the host', async () => {
		const heard: (readonly string[])[] = [];
		await renderView(Preview, {
			value: people,
			auiOptions: { emial: { mask: 'redact' }, email: { mask: 'redact' } },
			ownKeys: { emial: ['mask'], email: ['mask'] },
			onmasknotes: (notes) => heard.push(notes)
		});
		const note = t('aui.maskUnusedHint', {
			pattern: 'emial',
			suggestion: 'email'
		});
		await expect.poll(said).toEqual([note]);
		expect(heard.at(-1)).toEqual([note]);
	});

	it('is told to a host that asks for the masks, and not named above the document', async () => {
		const heard: unknown[] = [];
		await renderView(Preview, {
			value: people,
			auiOptions: { emial: { mask: 'redact' } },
			ownKeys: { emial: ['mask'] },
			maskWarning: (masks) => heard.push(...masks)
		});
		await expect
			.poll(() => heard)
			.toEqual([{ name: 'emial', suggestion: 'email' }]);
		expect(said()).toEqual([]);
	});

	it('is named with its file when an embedded file’s own aui file sets it', async () => {
		const files: Record<string, string> = {
			'data/people.json': JSON.stringify(people),
			'data/people.aui.json':
				'{ "emial": { "mask": "redact" }, "$[].email": { "mask": "redact" } }'
		};
		const heard: (readonly string[])[] = [];
		await renderView(Preview, {
			value: parseMarkdown('[People](data/people.json "embed")\n'),
			auiOptions: {},
			onmasknotes: (notes) => heard.push(notes),
			localFile: (path: string) =>
				Promise.resolve(path in files ? new Blob([files[path]]) : undefined)
		});
		const note = t('aui.maskUnusedInHint', {
			file: 'people.aui.json',
			pattern: 'emial',
			of: 'people.json',
			suggestion: 'email'
		});
		await expect.poll(said).toEqual([note]);
		expect(heard.at(-1)).toEqual([note]);
	});

	it('is looked for in the files a page embeds once they are read', async () => {
		await renderView(Preview, {
			value: parseMarkdown('[People](people.json "embed")\n'),
			auiOptions: { email: { mask: 'redact' }, phone: { mask: 'redact' } },
			ownKeys: { email: ['mask'], phone: ['mask'] },
			localFile: (path: string) =>
				Promise.resolve(
					path === 'people.json'
						? new Blob([JSON.stringify(people)])
						: undefined
				)
		});
		await expect
			.poll(said)
			.toEqual([t('aui.maskUnused', { pattern: 'phone' })]);
	});
});
