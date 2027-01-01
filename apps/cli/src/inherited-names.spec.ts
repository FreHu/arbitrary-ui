// Columns and aui keys named as what every object inherits (`constructor`, `__proto__`), read, compared and exported:
// they write nothing into what other objects inherit, and their masks hide as any other's.
import '@arbitrary-ui/shipped/install-core';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textsOfPage } from '@arbitrary-ui/viewer/export/masked-testing';
import { diffFiles } from './diff-files';
import { exportPage } from './export-page';
import type { ExportOptions, ReadOptions } from './export-file';
import { options, TempFolder } from './files-testing';
import { selectFile } from './query-file';
import { reportFiles } from './report-files';

const folder = new TempFolder();

/** Lists the fields of what every object, and `Object` itself, can be reached through. */
const inherited = () =>
	[
		Object,
		Object.prototype,
		Object.prototype.toString,
		Object.prototype.valueOf
	].map((o) => Object.getOwnPropertyNames(o).sort());
const BEFORE = inherited();

// Written as text: in an object literal, `__proto__` would set the prototype.
const AUI =
	'{"constructor":{"label":"Team","mask":"redact"},"__proto__":{"label":"Proto","mask":"redact"}}';
const rows = (v: string) =>
	`[{"id":1,"constructor":"SECRET-A${v}","__proto__":"SECRET-B${v}"},{"id":2}]`;
const csv = 'id,constructor,__proto__\n1,SECRET-C,SECRET-D\n2,,\n';
const markdown = [
	'# Names',
	'',
	// Unescaped, `__proto__` is bold text: the column would be `proto`.
	'| constructor | \\_\\_proto\\_\\_ | valueOf |',
	'| --- | --- | --- |',
	'| **SECRET-E** | [SECRET-F](f.md) | **3** |',
	'',
	'![data](d.json)',
	''
].join('\n');

const FILES = {
	'd.json': rows('1'),
	'd.aui.json': AUI,
	'e.json': rows('2'),
	'c.csv': csv,
	'c.aui.json': AUI,
	'm.md': markdown,
	'm.aui.json': AUI
};

const NO_CODE = { js: '', css: '' };

describe('names every object inherits', () => {
	it.each(['d.json', 'c.csv', 'm.md'])(
		'%s: exports with no masked value in the page',
		async (name) => {
			folder.write(FILES);
			const path = join(folder.dir, name);
			const { parts } = await exportPage(
				path,
				options<ExportOptions>(),
				NO_CODE
			);
			const texts = await textsOfPage(parts.join(''));
			expect(texts.join('\n').match(/SECRET-\w+/g)).toBeNull();
			const { matches } = await selectFile(path, '$', options<ReadOptions>());
			expect(JSON.stringify(matches)).not.toContain('SECRET-');
			expect(inherited()).toEqual(BEFORE);
		}
	);

	it('compares two files and counts them', async () => {
		folder.write(FILES);
		const paths = ['d.json', 'e.json'].map((n) => join(folder.dir, n));
		const diff = await diffFiles(paths, options({}));
		const report = await reportFiles(
			paths,
			{ sidecars: true, language: 'en' },
			{ locale: 'en-US' }
		);
		expect(`${diff.text}${JSON.stringify(report.report)}`).not.toContain(
			'SECRET-'
		);
		expect(inherited()).toEqual(BEFORE);
	});
});
