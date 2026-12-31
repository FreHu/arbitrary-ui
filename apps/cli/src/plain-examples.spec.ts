// Writes the plain copy of every example, as an exported page shows it where scripts don't run: each kind of
// data the app opens is written, stays small, and holds nothing that runs or loads. It is in the CLI's
// project for its state modules, which run there as in a browser (asClient).
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { examples, loadExample } from '@arbitrary-ui/examples';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import { plainCopyIn } from '@arbitrary-ui/viewer/export/masked-testing';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import '@arbitrary-ui/shipped/install-core';

/** Matches what no plain copy may hold: a script, a handler, an address the page would load. */
const RUNS_OR_LOADS =
	/<(?:script|img|iframe|object|embed|link|audio|video|source|svg)\b|<[^>]*\s(?:on\w+|src|srcset)=|href="(?!#|https?:|mailto:|tel:)/i;

/** Lists the examples that open as text, as nothing can read them. */
const UNREAD = new Set(['aliases-that-expand-to-billions']);

describe('the plain copy of an example', () => {
	it.each(
		examples()
			.filter((e) => !UNREAD.has(e.id))
			.map((e) => [e.id, e] as const)
	)('%s', async (_, e) => {
		const failed = vi.spyOn(console, 'error').mockImplementation(() => {});
		onTestFinished(() => failed.mockRestore());
		const loaded = await loadExample(e);
		const name = e.file ?? e.id;
		const { auiOptions } = documentOptions({
			aui: loaded.auiText,
			names: { data: name },
			language: 'en'
		});
		const html = await exportHtml(
			{ js: '', css: '' },
			{
				read: {},
				title: name,
				value: parseResponse(loaded.text, name).value,
				auiOptions: { ...loaded.documentOptions, ...auiOptions },
				format: { locale: 'en', timeZone: 'UTC' },
				theme: '',
				css: '',
				language: 'en'
			}
		);
		expect(failed.mock.calls).toEqual([]);
		const copy = plainCopyIn(html);
		expect(copy).toContain('class="plain"');
		expect(copy).toMatch(/<\/div>$/);
		expect(RUNS_OR_LOADS.exec(copy)?.[0]).toBeUndefined();
		expect(copy.length).toBeLessThan(220_000);
		// More than the sentences every copy has: something of the data.
		expect(copy).toMatch(/<(?:td|dd|li|pre|h1|div class="v")/);
	});
});
