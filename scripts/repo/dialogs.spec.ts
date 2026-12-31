// A question has one dialog, viewer/src/render/QuestionDialog.svelte: the safe answer first, focused,
// given by Esc, and the focus back afterwards. A file that opens a dialog of its own is listed here with
// what it shows; a question goes through QuestionDialog instead.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

/** Matches a dialog element written or made, or one opened as a modal. */
const OPENS = /<dialog[\s>]|\.showModal\(|createElement\(\s*['"]dialog['"]/;

const OWN_DIALOG: Record<string, string> = {
	'packages/viewer/src/render/QuestionDialog.svelte': 'asks: every question',
	'packages/viewer/src/render/KeysDialog.svelte': 'shows the keys',
	'packages/viewer/src/changelog/ChangelogDialog.svelte': 'shows what changed',
	'packages/viewer/src/render/table/BoxTable.svelte': 'shows a table',
	'packages/images/src/render/LargeView.svelte': 'shows a picture'
};

const opening = globSync(
	['{packages,apps}/*/src/**/*.{ts,js,svelte,html}', 'apps/*/public/*.js'],
	{ cwd: root }
)
	.map((f) => f.replaceAll('\\', '/'))
	.filter((f) => !/\.spec\.ts$|testing\.ts$/.test(f))
	.filter((f) => OPENS.test(readFileSync(path.join(root, f), 'utf8')));

describe('a dialog', () => {
	it('is told however it is opened', () => {
		for (const code of [
			'<dialog\n\tclass="modal">',
			'<dialog>',
			'box.showModal();',
			"document.createElement('dialog')"
		])
			expect(code).toMatch(OPENS);
	});

	it('of a new question is QuestionDialog', () => {
		expect(opening.filter((f) => !(f in OWN_DIALOG))).toEqual([]);
	});

	it('is not excused in a file that no longer opens one', () => {
		expect(Object.keys(OWN_DIALOG).filter((f) => !opening.includes(f))).toEqual(
			[]
		);
	});
});
