import { describe, expect, it } from 'vitest';
import { messageOf } from '../infer/guards';
import { parseResponse } from '../infer/wire';
import { unreadDocument } from './unread-document';

/** Says what an export says of `text`, a file named `name`. */
function said(name: string, text: string) {
	try {
		parseResponse(text, name);
	} catch (e) {
		return unreadDocument(name, messageOf(e), text);
	}
	throw new Error(`${name} reads`);
}

describe('unreadDocument', () => {
	it.each<[string, string, number]>([
		['a.json', '[\n {"a": 1},\n {"a": \n]\n', 4],
		// V8 names no line here, and quotes a text that names one.
		['b.json', '{\n"see": "line 9",\n"a": x}', 3],
		['c.json', '{\n "a": 1\n', 3],
		['d.yaml', 'a: 1\nb: [1, 2\nc: 3\n', 3],
		['e.toml', 'a = 1\nb = \nc = 3\n', 2],
		['f.xml', '<r>\n <a>\n </b>\n</r>\n', 3]
	])('%s: says the file, the line and to fix it', (name, text, line) => {
		expect(said(name, text)).toBe(
			`${name} can't be read (line ${line}), so nothing was exported. Fix the error there, then export again.`
		);
	});

	it('leaves the line out where the message names none', () => {
		expect(unreadDocument('a.xlsx', 'Not a workbook')).toBe(
			"a.xlsx can't be read, so nothing was exported. Fix the error there, then export again."
		);
	});
});
