// The find over a markdown file that embeds others: what the page shows of them is found, marked, stepped
// to and named by its file, as soon as the file is read.
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { parseMarkdown } from '@arbitrary-ui/core/infer/markdown';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import { renderView } from '../table-testing';
import Preview from '../Preview.svelte';
import { PICKS, pagePicks } from '../picks.svelte';
import { box, marked, matchAt, status } from './find-testing';
import '../layout.css';

const rows = Array.from({ length: 60 }, (_, i) => `s${i + 1},${i + 1}000`);
const FOLDER: Record<string, string> = {
	'data/steps.csv': `step,state,ms\n${['build,P,1200', 'test,F,3407'].join('\n')}\n`,
	'data/steps.aui.json':
		'{ "state": { "label": "Outcome", "values": { "P": "Passed", "F": "Failed" } }, "ms": { "label": "Took" } }',
	'long.csv': `name,ms\n${rows.join('\n')}\n`,
	'part.md':
		'# Second part\n\nNotes from Vienna.\n\n## Costs\n\n[Inner steps](data/steps.csv "embed")\n',
	'masked.json':
		'[{ "id": 1, "email": "ada@x.cz" }, { "id": 2, "email": "b" }]',
	'masked.aui.json': '{ "email": { "mask": "redact" } }'
};
const REPORT = [
	'# Report',
	'',
	'Vienna first.',
	'',
	'## Timings',
	'',
	'[Steps](data/steps.csv "embed")',
	'',
	'[Part](part.md "embed")',
	'',
	'[Long](long.csv "embed")',
	'',
	'[People](masked.json "embed")',
	'',
	'Vienna last.'
].join('\n');

/** Renders the report, with the find open and its list shown; `hold` keeps a file from being read until it settles. */
async function start(hold: Record<string, Promise<unknown>> = {}) {
	await page.viewport(1000, 700);
	pagePicks.set(PICKS.findList, 'on');
	await renderView(Preview, {
		value: parseMarkdown(REPORT),
		schemaOptions: schemaOptionsOf('{}'),
		localFile: async (path: string) => {
			await hold[path];
			return path in FOLDER ? new Blob([FOLDER[path]]) : undefined;
		}
	});
	await userEvent.keyboard('{Control>}f{/Control}');
	await expect.poll(box).not.toBeNull();
}
const find = async (text: string) => {
	await userEvent.fill(box()!, text);
};
/** Lists the matches as the list words them: where, then the text. */
const listed = () =>
	[...document.querySelectorAll('.au-find-hit')].map((el) =>
		[...el.querySelectorAll('.where, .text')]
			.map((s) => s.textContent.replace(/\s+/g, ' ').trim())
			.join(': ')
	);
const step = () => userEvent.keyboard('{Enter}');

describe('the find in a report that embeds files', () => {
	it('finds a value of an embedded file as written and as shown, named by its file, and marks it', async () => {
		await start();
		await find('test');
		await expect
			.poll(listed)
			.toEqual(['Timings › steps.csv › #2 › Step: test']);
		await expect.poll(marked).toBe('["blocks",1,"value",1,"step"]');
		await find('failed');
		await expect
			.poll(listed)
			.toEqual(['Timings › steps.csv › #2 › Outcome: Failed']);
		await expect.poll(marked).toBe('["blocks",1,"value",1,"state"]');
	});

	it('steps through the text and an embedded markdown file in the order they show', async () => {
		await start();
		await find('vienna');
		await expect
			.poll(listed)
			.toEqual([
				'Report: Vienna first.',
				'Timings › part.md › Second part: Notes from Vienna.',
				'Timings: Vienna last.'
			]);
		await expect.poll(status).toBe(matchAt('1', '3'));
		await step();
		await expect
			.poll(marked)
			.toMatch(/^\["blocks",2,"value","blocks",0,"text"/);
		await step();
		await expect.poll(status).toBe(matchAt('3', '3'));
	});

	it('goes to a row on a later page of an embedded table', async () => {
		await start();
		await find('s57');
		await expect.poll(listed).toHaveLength(1);
		await expect.poll(marked).toBe('["blocks",3,"value",56,"name"]');
	});

	it('finds an embed’s caption; an embed inside an embed is a link, found by its caption alone', async () => {
		await start();
		await find('steps');
		await expect
			.poll(listed)
			.toEqual(['Timings: Steps', 'Timings › part.md › Costs: Inner steps']);
	});

	it('finds nothing a mask covers', async () => {
		await start();
		await find('ada@x.cz');
		await expect.poll(status).toBe('No matches');
		expect(document.querySelector('.au-find-note')?.textContent).toBe(
			t('find.masked')
		);
	});

	it('takes in a file that is read later, the match in view staying in view', async () => {
		const later = Promise.withResolvers<void>();
		await start({ 'part.md': later.promise });
		await find('vienna');
		await expect.poll(() => listed().length).toBe(2);
		await step();
		await expect.poll(status).toBe(matchAt('2', '2'));
		await expect.poll(marked).toMatch(/^\["blocks",5/);
		const at = marked();
		later.resolve();
		await expect.poll(() => listed().length).toBe(3);
		await expect.poll(status).toBe(matchAt('3', '3'));
		expect(marked()).toBe(at);
	});
});
