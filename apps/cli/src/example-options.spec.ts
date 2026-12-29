// Holds that no example's aui file names a column or a field its data doesn't have: the check on a page and on the
// command line, over real shapes of data. It is in the CLI's project for its state modules.
import { expect, it } from 'vitest';
import { examples, loadExample } from '@arbitrary-ui/examples';
import { readAui } from '@arbitrary-ui/core/infer/aui';
import { keysSet } from '@arbitrary-ui/core/infer/column-names';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { unmatchedKeys } from '@arbitrary-ui/core/infer/unmatched-keys';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import {
	documentOptions,
	withComments
} from '@arbitrary-ui/core/input/sidecar-options';
import { tableWarningsOf } from '@arbitrary-ui/viewer/report';
import '@arbitrary-ui/shipped/install-core';

/** Lists the examples that open as text, as nothing can read them. */
const UNREAD = new Set(['aliases-that-expand-to-billions']);

it.each(
	examples()
		.filter((e) => !UNREAD.has(e.id) && !e.id.includes('huge'))
		.map((e) => [e.id, e] as const)
)('%s', async (_, e) => {
	const loaded = await loadExample(e);
	const name = e.file ?? e.id;
	const { value, comments } = parseResponse(loaded.text, name);
	const { auiOptions, schemaOptions } = documentOptions({
		aui: loaded.auiText,
		folders: loaded.folderAui,
		parts: loaded.parts,
		names: { data: name },
		language: 'en'
	});
	const own = keysSet([readAui(loaded.auiText ?? '').file]);
	const under = withComments(comments, schemaOptions, loaded.documentOptions);
	expect(
		tableWarningsOf(
			value,
			auiOptions,
			{ locale: 'en', timeZone: 'UTC' },
			under,
			[],
			own
		)
	).toEqual([]);
	if (!(value instanceof MarkdownDoc))
		expect(
			unmatchedKeys(Object.keys(own), value, { ...under, ...auiOptions })
		).toEqual([]);
});
