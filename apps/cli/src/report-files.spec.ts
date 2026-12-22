import { describe, expect, it } from 'vitest';
import { diffFiles } from './diff-files';
import { TempFolder } from './files-testing';
import { reportFiles } from './report-files';

const o = { sidecars: true, language: 'en' } as const;
const folder = new TempFolder();

describe('Rails translations on the command line', () => {
	const files = () =>
		folder.writeAll({
			'en.yml': 'en:\n  hi: Hi %{name}\n  bye: Bye\n',
			'fr.yml': 'fr:\n  hi: Salut %{nom}\n  bye: Au revoir\n',
			'cs.yml': 'cs:\n  hi: Ahoj %{name}\n'
		});

	it('report counts what every language lacks and gets wrong', async () => {
		const { files: names, report } = await reportFiles(files(), o, {});
		expect(names).toEqual(['en.yml', 'fr.yml', 'cs.yml']);
		expect(report.translations).toMatchObject([
			{
				source: 'en',
				languages: [
					{ language: 'en', missing: 0, wrong: 0 },
					{ language: 'fr', missing: 0, wrong: 1 },
					{ language: 'cs', missing: 1, wrong: 0 }
				],
				wrong: [{ key: 'hi', language: 'fr' }]
			}
		]);
	});

	it('diff names a text without its language’s key', async () => {
		const { text } = await diffFiles(files().slice(0, 2), {
			...o,
			format: 'patch'
		});
		expect(JSON.parse(text)).toEqual([
			{ op: 'replace', path: '/hi', value: 'Salut %{nom}' },
			{ op: 'replace', path: '/bye', value: 'Au revoir' }
		]);
	});

	it('report stops where fewer than two files read', async () => {
		const paths = folder.writeAll({ 'en.json': '{}', 'cs.json': '{' });
		await expect(reportFiles(paths, o, {})).rejects.toThrow('1 of them');
	});
});
