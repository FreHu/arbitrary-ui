// An exported page says every warning its file has: each kind, from the toolbar of the viewer's preview
// page (VS Code, DeepSeek Harness). The command line's export is held to the same files in its own package.
import { describe, expect, it } from 'vitest';
import { openTogether } from '@arbitrary-ui/core/input/open-together';
import { docShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import {
	everyExport,
	shownToExport
} from '@arbitrary-ui/viewer/preview-page/export-testing';
import { TOKEN_SIGNATURE } from '@arbitrary-ui/core/infer/token-testing';
import './install-core';
import { warningLine } from '@arbitrary-ui/core/input/file-warnings';
import { plainPage } from '@arbitrary-ui/viewer/export/plain-page';
import {
	kindsSaid,
	manyNotShown,
	pageDoc,
	WARNING_SAMPLES
} from './warning-samples-testing';

/** Exports the page of `name` as the preview page does once it showed it. */
async function exported(
	name: string,
	data: string | Uint8Array<ArrayBuffer>,
	beside: { auiText?: string } = {},
	/** Holds the files of its folder, by name, for what it embeds. */
	files: Record<string, string> = {}
) {
	const { doc } = await docShown({ name, text: data }, beside, 'en');
	const exports = {
		runtime: () => Promise.resolve({ js: '', css: '' }),
		folder: () =>
			Promise.resolve({
				files: Object.keys(files),
				read: (path: string) =>
					Promise.resolve(
						files[path] === undefined
							? undefined
							: new TextEncoder().encode(files[path])
					)
			})
	};
	const [page] = await everyExport(shownToExport(doc!, exports), exports);
	return pageDoc(await page.data.text());
}

describe('a page exported from a preview', () => {
	it.each(Object.entries(WARNING_SAMPLES))(
		'says %s of the file that has it',
		async (kind, [name, data]) => {
			expect(kindsSaid(await exported(name, data))).toContain(kind);
		}
	);

	it('lists all of a workbook that isn’t shown, in the page, its plain copy and as a line', async () => {
		const page = await exported('sales.xlsx', manyNotShown());
		const [warning] = page.warnings!;
		expect(warning.places.map((p) => p.text)).toEqual([
			...[1, 2, 3, 4, 5, 6].map((n) => `“Chart ${n}” (a chart)`),
			'2 comments'
		]);
		const end =
			'“Chart 6” (a chart)§2 comments. Hidden in Excel, shown here: 1 row.';
		expect(warningLine(warning)).toContain(end.replace('§', ', '));
		const plain = plainPage({
			...page,
			title: 'sales',
			format: { locale: 'en' },
			language: 'en',
			theme: '',
			css: ''
		});
		expect(plain).toContain(end.replace('§', ' · '));
		expect(plain).not.toMatch(/and \d+ more/);
	});

	it('names the file in what it says of it', async () => {
		const page = await exported(...WARNING_SAMPLES['guessed-encoding']);
		expect(page.warnings?.[0].intro).toContain('towns.csv');
	});

	it('says nothing of a file with nothing wrong', async () => {
		const page = await exported('orders.csv', 'id,total\n1,2\n');
		expect(page).not.toHaveProperty('warnings');
		expect(page).not.toHaveProperty('duplicates');
	});

	it('gives the words in its own language, without the advice only a reader of the app can take', async () => {
		const page = await exported(...WARNING_SAMPLES['no-header']);
		expect(page.warnings?.map((w) => w.intro)).toEqual([
			expect.not.stringContaining('"header"')
		]);
	});

	describe('of a token', () => {
		const [name, data] = WARNING_SAMPLES.token;

		it('carries what it says and when it expires, not its signature', async () => {
			const page = await exported(name, data);
			expect(page.token).toEqual({
				kind: 'signed',
				expires: 1_700_003_600_000
			});
			expect(page.value).toMatchObject({ payload: { sub: 'ann' } });
			expect(page.schema).toContain('Expiration Time');
			expect(JSON.stringify(page)).not.toContain(TOKEN_SIGNATURE);
		});

		it('goes into no export as written once a claim is masked', async () => {
			const { doc } = await docShown(
				{ name, text: data },
				{ auiText: '{ "sub": { "mask": "redact" } }' },
				'en'
			);
			const exports = {
				runtime: () => Promise.resolve({ js: '', css: '' }),
				folder: undefined
			};
			const saved = await everyExport(shownToExport(doc!, exports), exports);
			const texts = saved.flatMap((s) => s.texts).join('\n');
			expect(saved.map((s) => s.as)).toContain('page');
			expect(texts).not.toContain((data as string).split('.')[1]);
			expect(texts).not.toContain('"ann"');
		});

		it('tells no expiry its mask hides', async () => {
			const page = await exported(name, data, {
				auiText: '{ "exp": { "mask": "redact" } }'
			});
			expect(JSON.stringify(page)).not.toContain('1700003600');
		});
	});

	const embeds = (
		beside: { auiText?: string },
		files: Record<string, string>
	) =>
		exported(
			'report.md',
			Object.keys(files)
				.map((name) => `[${name}](${name} "embed")\n`)
				.join('\n'),
			beside,
			files
		);

	it('says what is wrong with each file it embeds, by name', async () => {
		const [, long] = WARNING_SAMPLES['long-rows'];
		const [, twice] = WARNING_SAMPLES['repeated-key'];
		const page = await embeds(
			{},
			{ 'long.csv': long as string, 'twice.json': twice as string }
		);
		expect(page.warnings?.map((w) => [w.file, w.kind])).toEqual([
			['long.csv', 'long-rows'],
			['twice.json', 'repeated-key']
		]);
	});

	/** Exports `files` open together, as the app does. */
	async function compared(files: { name: string; text: string }[]) {
		const together = openTogether(files);
		const exports = {
			runtime: () => Promise.resolve({ js: '', css: '' }),
			folder: undefined
		};
		const { doc } = await docShown(
			{ name: 'both.json', text: together.text },
			{ auiText: together.auiText },
			'en'
		);
		const [saved] = await everyExport(
			{
				...shownToExport({ ...doc!, rulesFrom: together.rules }, exports),
				comparison: {
					files,
					text: together.text,
					auiText: together.auiText ?? ''
				}
			},
			exports
		);
		return pageDoc(await saved.data.text());
	}

	it('says what is wrong with each file compared, a key written twice in the comparison’s own note', async () => {
		const [, long] = WARNING_SAMPLES['long-rows'];
		const page = await compared([
			{ name: 'old.csv', text: long as string },
			{ name: 'twice.json', text: '[{ "order": 1001, "a": 1, "a": 2 }]' }
		]);
		expect(page.warnings?.map((w) => [w.file, w.kind])).toEqual([
			['old.csv', 'long-rows']
		]);
		expect(page.rulesFrom?.leftOut?.join()).toContain('twice.0.a');
	});

	it('says a key written twice in a strip where the files open together show no such note', async () => {
		const [, twice] = WARNING_SAMPLES['repeated-key'];
		const page = await compared([
			{ name: 'one.json', text: twice as string },
			{ name: 'two.json', text: '[1, 2]' }
		]);
		expect(page.warnings?.map((w) => [w.file, w.kind])).toEqual([
			['one.json', 'repeated-key']
		]);
	});

	describe('with a mask', () => {
		const mask = (pattern: string) => ({
			auiText: JSON.stringify({ [pattern]: { mask: 'redact' } })
		});
		const SECRET = 'ann.secret@example.com';

		it('quotes no value of a row it warns of', async () => {
			const page = await exported(
				'people.csv',
				`name,email\nBob,${SECRET}\nCid,${SECRET}\nDee,${SECRET}\nAnn,${SECRET},${SECRET}\nEve,${SECRET}\n`,
				mask('email')
			);
			expect(kindsSaid(page)).toEqual(['long-rows']);
			expect(JSON.stringify(page.warnings)).not.toContain('secret');
		});

		it('names no key inside a value masked whole', async () => {
			const data = `{ "who": { "${SECRET}": 1, "${SECRET}": 2 }, "a": 1, "a": 2 }`;
			const page = await exported('who.json', data, mask('who'));
			expect(page.duplicates).toEqual([{ path: [], key: 'a', count: 2 }]);
			expect(page.warnings).toBeUndefined();
			expect(JSON.stringify(page)).not.toContain(SECRET);
		});

		it('names no key of an embedded value its mask hides', async () => {
			const page = await embeds(mask('$.blocks.who.who'), {
				'who.json': `{ "who": { "${SECRET}": 1, "${SECRET}": 2 } }`
			});
			expect(page.warnings).toBeUndefined();
			expect(JSON.stringify(page)).not.toContain(SECRET);
		});

		it('names no key at all where the whole document is masked', async () => {
			const page = await exported(
				'who.json',
				`{ "${SECRET}": 1, "${SECRET}": 2 }`,
				mask('$')
			);
			expect(page.duplicates).toBeUndefined();
			expect(page.warnings).toBeUndefined();
		});
	});
});
