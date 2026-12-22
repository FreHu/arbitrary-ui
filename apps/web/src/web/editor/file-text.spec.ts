import { EditorState, type ChangeSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { changedRange } from '@arbitrary-ui/core/input/changed-range';
import { FileText } from './file-text';

const TEXTS = {
	'Unix line ends': '{\n"a": 1,\n"b": 2\n}',
	'Windows line ends': '{\r\n"a": 1,\r\n"b": 2\r\n}\r\n',
	mixed: '{\r\n"a": 1,\n\r"b": 2\r\r\n}',
	'one line': '{}'
};

const open = (text: string) => ({
	file: new FileText(text),
	doc: EditorState.create({ doc: text }).doc
});

/** Edits the document of `text` and gives the file's text after it. */
function edit(text: string, changes: ChangeSpec): string {
	const state = EditorState.create({ doc: text });
	const tr = state.update({ changes });
	return new FileText(text).edited(state.doc, tr.changes, tr.newDoc).text;
}

describe('FileText', () => {
	it.each(Object.entries(TEXTS))(
		'finds each place both ways: %s',
		(_, text) => {
			const { file, doc } = open(text);
			expect(file.fits(doc)).toBe(true);
			for (let at = 0; at <= text.length; at++) {
				const inside = text[at - 1] === '\r' && text[at] === '\n';
				const place = file.toDoc(doc, at);
				// The text before it, its line ends one character each, is as long as the place says.
				const before = text.slice(0, inside ? at - 1 : at);
				expect(place, `${at}`).toBe(before.replace(/\r\n?/g, '\n').length);
				if (!inside) expect(file.toText(doc, place), `${at}`).toBe(at);
			}
		}
	);

	it('gives an edited text back with the line ends it had', () => {
		const at = (text: string, s: string) =>
			open(text).file.toDoc(open(text).doc, text.indexOf(s));
		for (const [name, text] of Object.entries(TEXTS)) {
			if (name === 'one line') continue;
			const from = at(text, '1');
			expect(edit(text, { from, to: from + 1, insert: '12' }), name).toBe(
				text.replace('1', '12')
			);
		}
		const crlf = TEXTS['Windows line ends'];
		expect(edit(crlf, { from: 1, insert: '\n' })).toBe(
			crlf.replace('{', '{\r\n')
		);
		// All of it deleted, then a line typed: still the file's line ends.
		const state = EditorState.create({ doc: crlf });
		const gone = state.update({ changes: { from: 0, to: state.doc.length } });
		const empty = new FileText(crlf).edited(
			state.doc,
			gone.changes,
			gone.newDoc
		);
		const typed = gone.state.update({ changes: { from: 0, insert: 'a\nb' } });
		expect(empty.edited(gone.newDoc, typed.changes, typed.newDoc).text).toBe(
			'a\r\nb'
		);
	});
});

describe('changedRange', () => {
	it('cuts no Windows line end in two', () => {
		const texts = Object.values(TEXTS);
		for (const was of [...texts, 'a\rb', 'a\nb', 'a\r\nb', 'a\r\r\nb'])
			for (const now of [...texts, 'a\rb', 'a\nb', 'a\r\nb', 'a\r\n\nb']) {
				const { start, endWas, endNow } = changedRange(was, now);
				const { file, doc } = open(was);
				const state = EditorState.create({ doc });
				const after = state.update({
					changes: {
						from: file.toDoc(doc, start),
						to: file.toDoc(doc, endWas),
						insert: now.slice(start, endNow)
					}
				}).newDoc;
				expect(after.toString(), JSON.stringify([was, now])).toBe(
					open(now).doc.toString()
				);
			}
	});
});
