// The welcome page's "What it reads" is where a reader looks for their file: every format the app and its
// plugins open is named there.
import { describe, expect, it } from 'vitest';
import { pickerTypes } from '@arbitrary-ui/core/infer/file-names';
import welcome from '@arbitrary-ui/examples/getting-started/welcome.md?raw';
import { shippedCore } from './core';

/** Holds what a format goes by where that isn't its extension in capitals. */
const NAMES: Record<string, string> = {
	'.yml': 'YAML',
	'.ipynb': 'Jupyter',
	'.jsonl': 'JSON Lines',
	'.log': 'Logs',
	'.md': 'Markdown',
	'.xlf': 'XLIFF',
	'.xlsx': 'Excel',
	// Many formats of one kind: the kind is what a reader looks for.
	'image/*': 'Images',
	'audio/*': 'Sound',
	'video/*': 'Video'
};

/** Lists every format opened, each by its extension, or by its kind where a plugin opens a whole kind. */
const formats = [
	...Object.values(pickerTypes()).flat(),
	...shippedCore.flatMap((p) =>
		(p.files ?? []).flatMap((f) =>
			f.mime.endsWith('/*') ? [f.mime] : f.extensions
		)
	)
];

/** Holds the welcome page's section on formats, up to the next heading. */
const section = welcome.split('\n## What it reads\n')[1]?.split('\n## ')[0];

describe('the welcome page', () => {
	it('names every format the app opens', () => {
		const words = (section ?? '').toLowerCase().split(/[^a-z0-9 ]+/);
		const named = (name: string) =>
			words.some((w) => ` ${w} `.includes(` ${name.toLowerCase()} `));
		expect(formats.length).toBeGreaterThan(20);
		expect(
			formats.filter((f) => !named(NAMES[f] ?? f.slice(1).toUpperCase()))
		).toEqual([]);
	});
});
