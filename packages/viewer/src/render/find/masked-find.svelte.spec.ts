// A masked value is found nowhere: a match would tell what the mask hides. Every search says that it leaves
// masked values out, whatever it finds, or its silence would tell as much.
import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { ComponentProps } from 'svelte';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { masked } from '@arbitrary-ui/core/infer/as-shown';
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import DocumentViews from '../../document/DocumentViews.svelte';
import { ViewChoices } from '../../document/view-choices.svelte';
import Preview from '../Preview.svelte';
import { show } from '../table-testing';
import { DocumentFind } from './document-find.svelte';

import '../layout.css';

const EMAIL = 'ada@secret.cz';
const CARD = '4242 1111 2222 9876';
const PEOPLE = [
	{ id: 1, name: 'Ada', email: EMAIL, card: CARD },
	{ id: 2, name: 'Bob', email: 'bob@other.cz', card: CARD }
];
const MASKS: AuiOptions = { email: { mask: 'redact' }, card: { mask: 'ends' } };
const FORMAT = { locale: 'en-US', timeZone: 'UTC' };
const note = () =>
	[...document.querySelectorAll('.au-find-note')].map((e) =>
		e.textContent?.trim()
	);

/** Runs `queries` through the find a host shares with a preview of `value`; what each finds, and what is said. */
async function hostFinds(
	value: unknown,
	auiOptions: AuiOptions,
	queries: string[],
	more: Partial<ComponentProps<typeof Preview>> = {}
) {
	let find!: DocumentFind;
	const stop = $effect.root(() => {
		find = new DocumentFind();
	});
	await render(Preview, {
		value,
		auiOptions,
		format: FORMAT,
		find,
		ownSearch: false,
		onsearchable: (s) => find.setDocument(s.value, undefined, s.scope, s.masks),
		...more
	});
	const out: { total: number | undefined; said: string | undefined }[] = [];
	for (const q of queries) {
		find.query = q;
		flushSync();
		await expect.poll(() => !!find.found && !find.searching).toBe(true);
		out.push({ total: find.found?.total, said: find.maskedNote });
	}
	find.query = '';
	flushSync();
	expect(find.maskedNote).toBeUndefined();
	stop();
	return out;
}

const said = t('find.masked');

describe('a masked value', () => {
	it.each<[string, unknown, AuiOptions]>([
		['a document', PEOPLE, MASKS],
		[
			'the part select shows',
			{ people: PEOPLE, x: 1 },
			{ ...MASKS, $: { select: '$.people' } }
		],
		[
			'several matches of select',
			{ people: PEOPLE, x: 1 },
			{ ...MASKS, $: { select: '$.people[?@.id > 0]' } }
		],
		[
			'a comparison',
			{ a: PEOPLE[0], b: PEOPLE[1] },
			{ ...MASKS, $: { view: 'pivot' } }
		],
		['a page that holds only the masks', masked(PEOPLE, MASKS), MASKS]
	])(
		'isn’t found in %s by a host’s find, which says so',
		async (_, value, o) => {
			expect(await hostFinds(value, o, [EMAIL, '1111', 'Ada'])).toEqual([
				{ total: 0, said },
				{ total: 0, said },
				{ total: 1, said }
			]);
		}
	);

	it('is found, with nothing said, where no mask covers it', async () => {
		expect(await hostFinds(PEOPLE, {}, [EMAIL])).toEqual([
			{ total: 1, said: undefined }
		]);
	});

	it('isn’t found once the reader masks its column, with nothing saved', async () => {
		const choices = new ViewChoices();
		choices.set([], 'mask', 'redact', { key: 'email' });
		expect(await hostFinds(PEOPLE, {}, [EMAIL], { choices })).toEqual([
			{ total: 0, said }
		]);
	});

	it.each([
		['preview', false],
		// They show the file itself, masked values too.
		['outline', true],
		['structure', true]
	] as const)(
		'is found by the %s’s own search only where it shows: %s',
		async (view, shows) => {
			await page.viewport(1200, 800);
			await render(DocumentViews, {
				value: PEOPLE,
				view,
				settings: {
					auiOptions: MASKS,
					format: FORMAT,
					theme: '',
					css: '',
					language: 'en'
				}
			});
			if (view === 'preview') await userEvent.keyboard('{Control>}f{/Control}');
			const input = () =>
				document.querySelector<HTMLInputElement>('input[type=search]');
			await expect.poll(input).not.toBeNull();
			const read = () =>
				document.querySelector('.au-find-status')?.textContent?.trim();
			await userEvent.fill(input()!, EMAIL);
			await expect
				.poll(read)
				[shows ? 'toMatch' : 'toBe'](shows ? /^1/ : t('find.noMatches'));
			expect(note()).toEqual(shows ? [] : [said]);
			await userEvent.fill(input()!, 'Bob');
			await expect.poll(read).toMatch(/^1/);
			expect(note()).toEqual(shows ? [] : [said]);
		}
	);

	it('isn’t found by a table’s search', async () => {
		// A short table has no search.
		const rows = Array.from({ length: 12 }, (_, i) => ({
			...PEOPLE[0],
			id: i
		}));
		await show(rows, MASKS);
		await userEvent.click(
			page.getByRole('button', { name: t('table.searchItems') })
		);
		await userEvent.keyboard(EMAIL);
		await expect.poll(note).toEqual([said]);
		await expect
			.poll(
				() => document.querySelectorAll('.au-table tbody tr[data-row]').length
			)
			.toBe(0);
	});
});
