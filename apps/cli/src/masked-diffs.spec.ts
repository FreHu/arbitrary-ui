// Reads back what a comparison writes: a field one file masks is masked in both, in every output, and
// still reads as changed where it changed, and as the same where it didn't.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import '@arbitrary-ui/shipped/install-core';
import { resolveOptions } from '@arbitrary-ui/core/infer/aui';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { comparisonFiles } from '@arbitrary-ui/core/input/work-files';
import {
	leaks,
	SECRET,
	textsOfFiles,
	textsOfPage
} from '@arbitrary-ui/viewer/export/masked-testing';
import { exportHtml } from '@arbitrary-ui/viewer/export/page-testing';
import { basename } from 'node:path';
import { diffFiles } from './diff-files';
import { TempFolder } from './files-testing';
import { reportFiles } from './report-files';

const folder = new TempFolder();
const NEW = SECRET.replace('@', '2@');
const SAME = 'ann.secret.same@example.com';
const o = { sidecars: true, language: 'en' } as const;

/** Holds a file as each format writes it: `changed` changes between the two, `same` doesn't. */
const formats: Record<string, (changed: string, same: string) => string> = {
	'a table.csv': (changed, same) =>
		`id,name,email\n1,Ann,${changed}\n2,Bob,${same}\n3,Cid,c@example.com\n`,
	'a list.json': (changed, same) =>
		JSON.stringify([
			{ id: 1, email: changed },
			{ id: 2, email: same }
		]),
	'an object.json': (changed, same) =>
		JSON.stringify({
			owner: { email: changed },
			users: [{ id: 2, email: same }]
		}),
	'keyed by it.json': (changed, same) =>
		JSON.stringify([
			{ email: changed, n: 1 },
			{ email: same, n: 2 }
		]),
	'settings.yaml': (changed, same) =>
		`owner:\n  email: ${changed}\nother:\n  email: ${same}\n`,
	'data.toml': (changed, same) =>
		`email = "${changed}"\n[other]\nemail = "${same}"\n`,
	'data.xml': (changed, same) =>
		`<r><a><email>${changed}</email></a><b><email>${same}</email></b></r>`,
	'log.ndjson': (changed, same) =>
		`{"id":1,"email":"${changed}"}\n{"id":2,"email":"${same}"}\n`,
	'page.md': (changed, same) =>
		`---\nemail: ${changed}\n---\n\n| id | email |\n| - | - |\n| 1 | ${same} |\n`,
	'toml page.md': (changed) => `+++\nemail = "${changed}"\n+++\nText\n`
};

/** Writes the two files of `format`, one address changed between them; gives their paths and extension. */
function twoFiles(format: string) {
	const write = formats[format];
	const ext = format.slice(format.lastIndexOf('.'));
	const paths = folder.writeAll({
		[`first${ext}`]: write(SECRET, SAME),
		[`second${ext}`]: write(NEW, SAME)
	});
	return { paths, ext };
}

/** Lists the cases: each format, each side and each kind of mask once. */
const CASES: [name: string, side: string, mask: string][] = [
	...Object.keys(formats).map((name): [string, string, string] => [
		name,
		'first',
		'email'
	]),
	['a list.json', 'second', 'email'],
	['a list.json', 'first', 'redact'],
	['a list.json', 'first', 'ends'],
	['a list.json', 'first', 'prefix']
];

it.each(CASES)(
	'on %s, a mask in the %s file’s aui file: %s',
	async (name, side, mask) => {
		const { paths, ext } = twoFiles(name);
		const aui = folder.write({
			[`${side}.aui.json`]: JSON.stringify({ email: { mask } })
		});
		const markdown = await diffFiles(paths, { ...o, format: 'markdown' });
		const outputs = [markdown.text, ...markdown.warnings];
		const isText = ext === '.md';
		if (!isText) {
			const patch = await diffFiles(paths, { ...o, format: 'patch' });
			outputs.push(patch.text);
			expect(JSON.parse(patch.text)).not.toEqual([]);
			const { report } = await reportFiles(paths, o, { locale: 'en' });
			outputs.push(JSON.stringify(report));
		}

		// As the app has the files open together: exported as a page, and zipped.
		const files = [...paths, aui].map((path) => ({
			name: basename(path),
			text: readFileSync(path, 'utf8')
		}));
		const c = openTogether(files);
		const value = parseResponse(c.text).value;
		const auiOptions = c.optionsIn('en');
		outputs.push(
			...(await textsOfPage(
				await exportHtml(
					{ js: '', css: '' },
					{
						title: 'x',
						read: {},
						value,
						auiOptions,
						schemaOptions: c.statedIn('en'),
						format: {},
						css: '',
						theme: '',
						language: 'en'
					}
				)
			)),
			...(await textsOfFiles(
				comparisonFiles(
					{
						files: files.map((f) => ({ name: f.name, data: f.text })),
						text: c.text,
						auiText: c.auiText ?? ''
					},
					{
						name: 'both.json',
						text: c.text,
						value,
						auiOptions,
						auiText: c.auiText ?? '',
						css: '',
						schema: '',
						schemaFiles: {}
					}
				)
			))
		);
		expect(leaks(outputs)).toEqual([]);

		// The one change shows, and no other: the unchanged address reads as the same.
		const lines = markdown.text.split('\n');
		const changes = lines.filter((l) =>
			isText ? /^[-+][^-+]/.test(l) : l.startsWith('- ')
		);
		const itsKey = name.startsWith('keyed') || isText;
		expect(changes).toHaveLength(itsKey ? 2 : 1);
	}
);

describe('masks of the files compared', () => {
	const diff = async (files: Record<string, string>) =>
		(
			await diffFiles(
				folder.writeAll(files).filter((p) => !p.endsWith('aui.json')),
				{ ...o, format: 'markdown' }
			)
		).text;

	it('hide the value whole where the two differ', async () => {
		const text = await diff({
			'a.json': `{ "user": { "email": "${SECRET}" } }`,
			'b.json': `{ "user": { "email": "bob@example.com" } }`,
			'a.aui.json': '{ "$.user.email": { "mask": "email" } }',
			'b.aui.json': '{ "email": { "mask": "ends" } }'
		});
		expect(text).toContain('`••••••••` → `•••••••• (2)`');
	});

	it('stay where the folders of the two set them differently', async () => {
		const text = await diff({
			'one/a.json': `{ "email": "${SECRET}" }`,
			'two/b.json': `{ "email": "${NEW}" }`,
			'one/aui.json': '{ "email": { "mask": "email" } }',
			'two/aui.json': '{ "email": { "mask": "ends" } }'
		});
		expect(leaks([text])).toEqual([]);
		expect(text).toContain('→');
	});

	it('hide the value whole where a folder’s differs from a file’s own, whichever shows more', async () => {
		for (const [folders, own] of [
			['email', 'redact'],
			['redact', 'email'],
			['email', 'ends']
		])
			for (const [at, ownAt] of [
				['$.email', '$.email'],
				['email', '$.email'],
				['$.email', 'email']
			]) {
				const text = await diff({
					'a.json': `{ "email": "${SECRET}" }`,
					'b.json': `{ "email": "${NEW}" }`,
					'aui.json': JSON.stringify({ [at]: { mask: folders } }),
					'a.aui.json': JSON.stringify({ [ownAt]: { mask: own } })
				});
				expect(text).toContain('`••••••••` → `•••••••• (2)`');
			}
	});

	it.each(['aui.json', 'a.aui.json'])(
		'stop the diff where they aren’t known: %s isn’t JSON',
		async (name) => {
			await expect(
				diff({
					'a.json': `{ "email": "${SECRET}" }`,
					'b.json': `{ "email": "${NEW}" }`,
					[name]: '{ "email": { "mask": "redact" }'
				})
			).rejects.toThrow(`${name}: not JSON.`);
		}
	);

	it('hide the value whole where a folder’s entry differs from a file’s own', async () => {
		const text = await diff({
			'a.json': `{ "email": "${SECRET}" }`,
			'b.json': `{ "email": "${NEW}" }`,
			'aui.json': JSON.stringify({
				$: { files: [{ $: { match: 'b*' }, email: { mask: 'email' } }] }
			}),
			'a.aui.json': '{ "$.email": { "mask": "redact" } }'
		});
		expect(text).toContain('`••••••••` → `•••••••• (2)`');
	});

	it('hide the value whole where the comparison’s own aui file differs from a file’s', async () => {
		const files = Object.entries({
			'a.json': `{ "email": "${SECRET}" }`,
			'b.json': `{ "email": "${NEW}" }`,
			'a.aui.json': '{ "$.email": { "mask": "redact" } }',
			'both.aui.json':
				'{ "email": { "mask": "email" }, "$[].email": { "mask": "email" } }'
		}).map(([name, text]) => ({ name, text }));
		const c = openTogether(files);
		expect(c.auiName).toBe('both.aui.json');
		const at = (key: string) =>
			resolveOptions(c.optionsIn('en'), [key, 'email'])?.mask;
		expect([at('a'), at('b')]).toEqual(['redact', 'redact']);
	});

	it('hide the value whole where one file masks two items of a list differently', async () => {
		const text = await diff({
			'a.json': `[{ "id": 1, "email": "${SECRET}" }, { "id": 2, "email": "x@example.com" }]`,
			'b.json': `[{ "id": 2, "email": "x@example.com" }, { "id": 1, "email": "${NEW}" }]`,
			'a.aui.json':
				'{ "$[0].email": { "mask": "redact" }, "$[1].email": { "mask": "email" } }'
		});
		expect(text).toMatch(/`••••••••` → `•••••••• \(\d\)`/);
	});

	it.each(['a.aui.json', 'aui.json'])(
		'in %s, follow an item to its place in the other file',
		async (aui) => {
			const text = await diff({
				'a.json': `[{ "id": 1, "email": "${SECRET}" }]`,
				'b.json': `[{ "id": 0, "email": "x@example.com" }, { "id": 1, "email": "${NEW}" }]`,
				[aui]: '{ "$[0].email": { "mask": "redact" } }'
			});
			expect(leaks([text])).toEqual([]);
		}
	);

	it.each(['strings.aui.json', 'aui.json'])(
		'in %s, reach an Android text by its place in the file',
		async (aui) => {
			const strings = (mail: string) =>
				`<resources><string name="hi">Hi</string><string name="mail">${mail}</string></resources>`;
			const text = await diff({
				'res/values/strings.xml': strings(SECRET),
				'res/values-cs/strings.xml': strings(NEW),
				[`res/values/${aui}`]:
					'{ "$.resources.string[1]": { "mask": "redact" } }'
			});
			expect(leaks([text])).toEqual([]);
			expect(text).toContain('string.mail');
		}
	);
});

it.each(Object.keys(formats))(
	'a mask on the whole of one of two files, %s, leaves nothing to compare',
	async (name) => {
		const { paths, ext } = twoFiles(name);
		folder.write({ 'first.aui.json': '{ "$": { "mask": "redact" } }' });
		const diff = diffFiles(paths, { ...o, format: 'markdown' });
		if (ext === '.md') expect(leaks([(await diff).text])).toEqual([]);
		else await expect(diff).rejects.toThrow(/nothing to compare/);
		const { report } = await reportFiles(paths, o, {});
		expect(leaks([JSON.stringify(report)])).toEqual([]);
	}
);

it.each([
	[
		'a compared file’s own',
		'first.aui.json',
		'{ "$[].emial": { "mask": "redact" } }'
	],
	['the comparison’s', 'both.aui.json', '{ "$.email": { "mask": "redact" } }']
])(
	'a mask in %s aui file that hides nothing is a warning',
	async (_, name, aui) => {
		const paths = folder.writeAll({
			'first.json': formats['a list.json'](SECRET, SAME),
			'second.json': formats['a list.json'](NEW, SAME)
		});
		const own = folder.write({ [name]: aui });
		const given = name === 'both.aui.json' ? [...paths, own] : paths;
		const { warnings } = await diffFiles(given, { ...o, format: 'markdown' });
		expect(warnings).toEqual([expect.stringContaining('hides nothing')]);
		expect(warnings[0]).toContain(name);
	}
);
