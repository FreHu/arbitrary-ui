// Holds the cut of a page's options (usedKeys) to what the page shows: each example says the same with the cut and
// without it, under its own options, and with a label on each of its fields in every way to name one. A view that
// makes columns the data has nowhere is found here, as no list of such views is ever complete.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { examples, loadExample, type Example } from '@arbitrary-ui/examples';
import {
	bareName,
	cellReading,
	EACH,
	pathPattern,
	type AuiOptions,
	type Path
} from '@arbitrary-ui/core/infer/aui';
import { placesIn } from '@arbitrary-ui/core/infer/unmatched-keys';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import {
	documentOptions,
	type DocumentLayers
} from '@arbitrary-ui/core/input/sidecar-options';
import { plainCopyIn } from '@arbitrary-ui/viewer/export/masked-testing';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import '@arbitrary-ui/shipped/install-core';

const EXAMPLES = join(import.meta.dirname, '../../../packages/examples/src');

/** Turns the cut off, for the page to compare with. */
const cut = vi.hoisted(() => ({ on: true, keys: [] as string[] }));
vi.mock(
	import('@arbitrary-ui/core/infer/used-keys'),
	async (importOriginal) => {
		const own = await importOriginal();
		return {
			...own,
			onlyUsed: (options, used) => {
				if (!cut.on) return options;
				const left = own.onlyUsed(options, used);
				cut.keys.push(...Object.keys(options).filter((k) => !(k in left)));
				return left;
			}
		};
	}
);

/** Lists the examples left out: one opens as text, one takes seconds and shows nothing the others don't. */
const LEFT_OUT = new Set(['aliases-that-expand-to-billions', 'huge-table']);
/** Limits the fields of an example that get labels: the first of a page's table, and enough of the rest. */
const FIELDS = 40;

/** Reads an example as the app opens it, with the files it embeds. */
async function read(e: Example) {
	const loaded = await loadExample(e);
	const name = e.file ?? e.id;
	const layers: DocumentLayers = {
		aui: loaded.auiText,
		parts: loaded.parts,
		stated: loaded.stated,
		folders: loaded.folderAui,
		names: { data: name },
		language: 'en'
	};
	const reading = cellReading(documentOptions(layers).auiOptions);
	const { value, comments } = parseResponse(loaded.text, name, reading);
	const options = documentOptions({
		...layers,
		comments,
		fileOptions: loaded.documentOptions
	});
	const files = new Map<string, Uint8Array>();
	for (const path of Object.keys(e.beside ?? {}))
		files.set(
			path,
			new Uint8Array(readFileSync(join(EXAMPLES, e.category, path)))
		);
	return { name, value, options, files };
}

/** Writes the plain copy of an example's page under `auiOptions`. */
async function copyOf(
	{ name, value, options, files }: Awaited<ReturnType<typeof read>>,
	auiOptions: AuiOptions
) {
	const html = await exportHtml(
		{ js: '', css: '' },
		{
			read: {},
			title: name,
			value,
			auiOptions,
			schemaOptions: options.schemaOptions,
			format: { locale: 'en', timeZone: 'UTC' },
			theme: '',
			css: '',
			language: 'en'
		},
		{
			folder: {
				files: [...files.keys()],
				read: (path) => Promise.resolve(files.get(path))
			}
		}
	);
	return plainCopyIn(html);
}

/** Labels fields of `value` each way one is named: by itself, by its place, and as a column of the table at the top. */
function labelled(value: unknown): AuiOptions {
	const names = new Set<string>();
	const out: AuiOptions = {};
	for (const path of placesIn(value, [])) {
		const last = path.at(-1);
		if (typeof last !== 'string' || last === EACH || names.has(last)) continue;
		if (names.size === FIELDS) break;
		names.add(last);
		const place: Path = path.map((s) => (typeof s === 'number' ? EACH : s));
		if (bareName(last)) out[last] = { label: `N ${last}` };
		out[pathPattern(place)] = { label: `P ${last}` };
		out[pathPattern([EACH, last])] = { label: `T ${last}` };
	}
	return out;
}

describe('every option of the examples', () => {
	it.each(
		examples()
			.filter((e) => !LEFT_OUT.has(e.id))
			.map((e) => [e.id, e] as const)
	)('%s', async (_, e) => {
		const example = await read(e);
		const own = example.options.auiOptions;
		for (const options of [own, { ...labelled(example.value), ...own }]) {
			cut.on = true;
			cut.keys = [];
			const after = await copyOf(example, options);
			const gone = cut.keys;
			cut.on = false;
			// Nothing cut, nothing to compare.
			const before = gone.length ? await copyOf(example, options) : after;
			// By its pieces, so a failure names the first words that changed.
			const pieces = (html: string) => html.split(/(?=<)/);
			const was = pieces(before);
			const changed = pieces(after).findIndex((p, i) => p !== was[i]);
			expect(
				changed < 0 ? [] : [was[changed], pieces(after)[changed], gone]
			).toEqual([]);
			expect(after.length).toBe(before.length);
		}
	});
});
