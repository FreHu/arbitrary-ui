import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { examples, loadExample } from '@arbitrary-ui/examples';
import { localFileProblem } from '../local-file-note';
import Preview from '../Preview.svelte';
import {
	currentHeading,
	headingEntries,
	renderOnce,
	renderView
} from '../table-testing';
import '../layout.css';

/** Holds a folder like a host: its files' text by their path from the document's folder. */
const FOLDER: Record<string, string> = {
	'timings.csv': 'step,ms\nbuild,1200\ntest,3400\n',
	'timings.aui.json': '{ "step": { "label": "Stage" } }',
	'trips.parquet': 'PAR1',
	'named.json': '{ "$schema": "https://example.com/s.json", "total": 5 }',
	'data/orders.json':
		'[{ "id": 1, "city": "Brno" }, { "id": 2, "city": "Vienna" }]',
	'part.md': [
		'Notes from the second agent.',
		'',
		'[Inner](timings.csv "embed")'
	].join('\n')
};

const REPORT = [
	'# Report',
	'',
	'[Timings](timings.csv "embed")',
	'',
	'[Orders][o]',
	'',
	'[Gone](gone.csv "embed")',
	'',
	'[Trips](trips.parquet "embed")',
	'',
	'[Plain](timings.csv "a tooltip")',
	'',
	'[Part](part.md "embed")',
	'',
	'[Named](named.json "embed")',
	'',
	'[o]: data/orders.json "embed"'
].join('\n');

/** Finds the figure an embed shows its file in, by its caption. */
const embed = (caption: string) =>
	page.getByRole('figure').filter({ hasText: caption }).first();

/** Reads the headings of the table an embed shows, by its caption. */
const headings = (caption: string) =>
	[
		...([...document.querySelectorAll('figure.au-markdown-embed')]
			.find((f) => f.querySelector('figcaption')?.textContent === caption)
			?.querySelectorAll('th[data-key] .au-th-sort') ?? [])
	].map((b) => b.textContent?.trim());

describe('a markdown file embedding the files beside it', () => {
	renderOnce(() =>
		renderView(Preview, {
			value: parseMarkdown(REPORT),
			auiOptions: { '$.blocks.orders[].city': { label: 'Town' } },
			localFile: (path: string) =>
				Promise.resolve(path in FOLDER ? new Blob([FOLDER[path]]) : undefined)
		})
	);

	it('shows a CSV as a table under its caption, its own aui file applied', async () => {
		const figure = embed('Timings');
		await expect
			.element(figure.getByRole('link', { name: 'Timings', exact: true }))
			.toHaveAttribute('href', 'timings.csv');
		await expect.poll(() => headings('Timings')).toEqual(['Stage', 'Ms']);
		await expect
			.element(figure.getByRole('cell', { name: 'build' }))
			.toBeVisible();
	});

	it('shows a JSON list as a table, reached by a reference link, the document’s options naming it', async () => {
		await expect.poll(() => headings('Orders')).toEqual(['ID', 'Town']);
		await expect
			.element(embed('Orders').getByRole('cell', { name: 'Vienna' }))
			.toBeVisible();
	});

	it('says that a file’s schema on the web isn’t loaded', async () => {
		await expect
			.element(
				embed('Named').getByRole('link', { name: 'https://example.com/s.json' })
			)
			.toBeVisible();
	});

	it('leaves a missing file a link that says so', async () => {
		const link = page.getByRole('link', {
			name: t('value.markdownEmbedMissing', { name: 'Gone' })
		});
		await expect.element(link).toHaveAttribute('href', 'gone.csv');
		await expect
			.element(link)
			.toHaveAttribute('title', localFileProblem({}, 'gone.csv'));
	});

	it('leaves a file of a kind it can’t show in place a link that says so', async () => {
		const link = page.getByRole('link', {
			name: t('value.markdownEmbedKind', { name: 'Trips' })
		});
		await expect.element(link).toHaveAttribute('href', 'trips.parquet');
		await expect
			.element(link)
			.toHaveAttribute(
				'title',
				t('value.markdownEmbedKindTitle', { path: 'trips.parquet' })
			);
	});

	it('leaves a link with another title a link in its sentence', async () => {
		await expect
			.element(page.getByRole('link', { name: 'Plain', exact: true }))
			.toHaveAttribute('title', 'a tooltip');
	});

	it('shows an embedded markdown file’s text, its own embed a link', async () => {
		const figure = embed('Part');
		await expect
			.element(figure.getByText('Notes from the second agent.'))
			.toBeVisible();
		await expect
			.element(figure.getByRole('link', { name: 'Inner', exact: true }))
			.toHaveAttribute('href', 'timings.csv');
		expect(figure.getByRole('table').elements()).toHaveLength(0);
	});
});

it('shows the embedded-files report’s files, as the web app reads them beside it', async () => {
	const e = examples().find((x) => x.id === 'a-report-made-of-embedded-files')!;
	const l = await loadExample(e);
	await renderView(Preview, {
		value: parseResponse(l.text, e.file).value,
		localFile: (path: string) =>
			e.beside?.[path]?.() ?? Promise.resolve(undefined)
	});
	await expect
		.poll(() => headings('Build steps'))
		.toEqual(['Step', 'Started', 'Time', 'Cached', 'Result']);
	await expect.poll(() => headings('Test suites')).toContain('Suite');
	const notes = embed("Reviewer's notes");
	await expect.element(notes.getByText(/blocks the release/)).toBeVisible();
	await expect
		.element(notes.getByRole('link', { name: "Reviewer's log", exact: true }))
		.toBeVisible();
});

it('leaves markdown that would freeze the page a link that says so, the report there meanwhile', async () => {
	const slow = '*a'.repeat(30_000);
	const files: Record<string, string> = {
		'slow.md': slow,
		'also.md': `${slow} more`,
		'long.md': `# Long\n\n${'Words in a row.\n\n'.repeat(1000)}`
	};
	const unread = (name: string) =>
		page.getByRole('link', { name: t('value.markdownEmbedSlow', { name }) });
	await renderView(Preview, {
		value: parseMarkdown(
			'# Report\n\n[S](slow.md "embed")\n\n[A](also.md "embed")\n\n[L](long.md "embed")\n\nAfter.'
		),
		localFile: (path: string) =>
			Promise.resolve(path in files ? new Blob([files[path]]) : undefined)
	});
	await expect.element(page.getByText('After.')).toBeVisible();
	await expect.element(page.getByRole('link', { name: 'S' })).toBeVisible();
	expect(unread('S').elements()).toHaveLength(0);
	await expect.element(unread('S'), { timeout: 5000 }).toBeVisible();
	await expect.element(unread('A'), { timeout: 5000 }).toBeVisible();
	await expect
		.element(page.getByRole('heading', { name: 'Long' }))
		.toBeVisible();
});

it('reads the file once while the document is read again as its text is edited, again when the link names another', async () => {
	const asked: string[] = [];
	const localFile = (path: string) => {
		asked.push(path);
		return Promise.resolve(
			path in FOLDER ? new Blob([FOLDER[path]]) : undefined
		);
	};
	const { rerender } = await renderView(Preview, {
		value: parseMarkdown('[Timings](timings.csv "embed")'),
		localFile
	});
	await expect.poll(() => headings('Timings')).toEqual(['Stage', 'Ms']);
	await rerender({
		value: parseMarkdown('[Timings](timings.csv "embed")\n\nEdited.'),
		localFile: (path: string) => localFile(path)
	});
	await expect.element(page.getByText('Edited.')).toBeVisible();
	expect(asked.filter((p) => p === 'timings.csv')).toHaveLength(1);
	await rerender({
		value: parseMarkdown('[Timings](data/orders.json "embed")')
	});
	await expect.poll(() => headings('Timings')).toEqual(['ID', 'City']);
});

it('leaves every embed a link saying the file is missing on a host that reads no files beside the document', async () => {
	await renderView(Preview, {
		value: parseMarkdown('[Timings](timings.csv "embed")')
	});
	await expect
		.element(
			page.getByRole('link', {
				name: t('value.markdownEmbedMissing', { name: 'Timings' })
			})
		)
		.toBeVisible();
});

it("reads an embedded markdown file as a section: its title the link, its headings under the embed's, in the outline", async () => {
	const files: Record<string, string> = {
		'decisions.md':
			'# Decisions\n\nWhat is settled.\n\n## Decided\n\nText.\n\n## Open\n\nText.\n',
		'views.md': '# Views\n\n## Tables\n\nText.\n'
	};
	await renderView(Preview, {
		value: parseMarkdown(
			'# Backlog\n\nIntro.\n\n## Tracks\n\n[Decisions](decisions.md "embed")\n\n[Views](views.md "embed")\n'
		),
		localFile: (path: string) =>
			Promise.resolve(path in files ? new Blob([files[path]]) : undefined)
	});
	const title = page.getByRole('heading', { name: 'Decisions', level: 3 });
	await expect
		.element(title.getByRole('link', { name: 'Decisions' }))
		.toHaveAttribute('href', 'decisions.md');
	await expect
		.element(page.getByRole('heading', { name: 'Decided', level: 4 }))
		.toBeVisible();
	// Polled: an embed still loading (Views, the second) shows a caption until its title stands in.
	await expect
		.poll(
			() =>
				document.querySelectorAll('figure.au-markdown-embed figcaption').length
		)
		.toBe(0);

	// The embedded files' headings are listed in their places, under the embeds' own.
	await expect
		.poll(headingEntries)
		.toEqual([
			'Backlog',
			'Tracks',
			'Decisions',
			'Decided',
			'Open',
			'Views',
			'Tables'
		]);
	await page.getByRole('button', { name: 'Views', exact: true }).click();
	await expect.poll(currentHeading).toBe('Views');
	await expect
		.element(page.getByRole('heading', { name: 'Views', level: 3 }))
		.toBeInViewport();
});

describe('an embed with a schema and CSS beside its file', () => {
	const folder: Record<string, string> = {
		'orders.json': '[{ "st": "P", "qty": 2 }, { "st": "X", "qty": 1 }]',
		'orders.schema.json': JSON.stringify({
			type: 'array',
			items: {
				type: 'object',
				properties: {
					st: { title: 'Status', enum: ['P', 'S'] },
					qty: { title: 'Quantity', type: 'integer' }
				}
			}
		}),
		'orders.css': '.au-th { text-transform: uppercase; }'
	};
	renderOnce(() =>
		renderView(Preview, {
			value: parseMarkdown(
				[
					'# Orders',
					'',
					'| A | B |',
					'|---|---|',
					'| 1 | 2 |',
					'',
					'[Orders](orders.json "embed")'
				].join('\n')
			),
			localFile: (path: string) =>
				Promise.resolve(path in folder ? new Blob([folder[path]]) : undefined)
		})
	);

	it("names its columns by the schema's titles and flags a value the schema refuses", async () => {
		await expect.poll(() => headings('Orders')).toEqual(['Status', 'Quantity']);
		const figure = document.querySelector('figure.au-markdown-embed')!;
		await expect
			.poll(() =>
				[...figure.querySelectorAll('.au-invalid')].map((el) =>
					el.textContent?.trim()
				)
			)
			.toEqual(['X']);
	});

	it('keeps its CSS inside the embed: the page’s own table around it keeps its headings', async () => {
		const figure = document.querySelector('figure.au-markdown-embed')!;
		await expect
			.poll(() => getComputedStyle(figure.querySelector('th')!).textTransform)
			.toBe('uppercase');
		const own = [...document.querySelectorAll('th')].find(
			(th) => !figure.contains(th)
		)!;
		expect(getComputedStyle(own).textTransform).toBe('none');
	});
});

describe('a file’s own schema, inside a markdown page', () => {
	const schema = (more = '') =>
		`{"items":{"properties":{"card":{"minimum":1000},"n":{"minimum":5}${more}}}}`;
	const rows = '[{"card":42,"n":1},{"card":2000,"n":9}]';
	const flagged = () =>
		[...document.querySelectorAll('.au-invalid')].map((el) =>
			el.textContent?.trim()
		);

	it('marks no value a mask of its folder hides, and says nothing of it', async () => {
		const folder: Record<string, string> = {
			'months/a.json': rows,
			'months/a.schema.json': schema(),
			'months/aui.json': '{"card":{"mask":"redact"}}'
		};
		await renderView(Preview, {
			value: parseMarkdown('[A](months/a.json "embed")'),
			localFile: (path: string) =>
				Promise.resolve(path in folder ? new Blob([folder[path]]) : undefined)
		});
		await expect.poll(flagged).toEqual(['1']);
	});

	it('checks a file read into its place in the page', async () => {
		const doc = parseMarkdown('```json\n[]\n```');
		const [block] = doc.blocks;
		if (block.kind !== 'data') throw new Error('no data block');
		block.value = JSON.parse(rows);
		block.schema = { text: schema(), files: {} };
		await renderView(Preview, { value: doc });
		await expect.poll(flagged).toEqual(['42', '1']);
	});

	it('says that it can’t check against a schema that isn’t JSON', async () => {
		const folder: Record<string, string> = {
			'a.json': rows,
			'a.schema.json': '{ nope'
		};
		await renderView(Preview, {
			value: parseMarkdown('[A](a.json "embed")'),
			localFile: (path: string) =>
				Promise.resolve(path in folder ? new Blob([folder[path]]) : undefined)
		});
		await expect
			.poll(() => document.querySelector('.au-schema-unchecked')?.textContent)
			.toContain('Not checked against the schema');
	});
});
