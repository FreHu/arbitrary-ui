import { describe, expect, it } from 'vitest';
import { getLanguageService } from 'vscode-json-languageservice';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { t } from '../i18n/language.svelte';
import { readAui } from './aui';
import { OPTIONS, type OptionName } from './aui-options';
import { auiSchema } from './aui-schema';
import { stringify } from './json';

/** Checks an aui file's text as the web app's editor does (VS Code runs the same service): its problems' messages. */
async function editorProblems(text: string): Promise<string[]> {
	const service = getLanguageService({});
	service.configure({
		validate: true,
		schemas: [
			{
				uri: 'inmemory://aui.schema.json',
				fileMatch: ['*.aui.json'],
				schema: auiSchema()
			}
		]
	});
	const doc = TextDocument.create('file:///data.aui.json', 'json', 0, text);
	const problems = await service.doValidation(
		doc,
		service.parseJSONDocument(doc)
	);
	return problems.map((p) =>
		typeof p.message === 'string' ? p.message : p.message.value
	);
}

/** Says what the editor and readAui each make of one option's value, written on `pattern`. */
async function verdicts(name: string, value: unknown, pattern: string) {
	// Core's stringify writes a bigint as its digits, which readAui reads back as one.
	const text = stringify({ [pattern]: { [name]: value } });
	const problems = await editorProblems(text);
	const { errors } = readAui(text);
	return {
		editor: problems.length === 0,
		reader: errors.length === 0,
		problems,
		errors
	};
}

const names = Object.keys(OPTIONS) as OptionName[];

describe('every option, as readAui reads it and as the editor checks it', () => {
	it.each(names)('%s: the examples agree', async (name) => {
		const option = OPTIONS[name];
		const pattern = option.root ? '$' : 'amount';
		const { valid, invalid, readerOnly = [] } = option.examples;
		expect(
			valid.length && invalid.length,
			'valid and invalid examples'
		).toBeTruthy();
		for (const v of valid) {
			const r = await verdicts(name, v, pattern);
			expect(
				[r.editor, r.reader],
				`${stringify(v)} takes: ${[...r.problems, ...r.errors].join(' | ')}`
			).toEqual([true, true]);
		}
		for (const v of invalid) {
			const r = await verdicts(name, v, pattern);
			expect([r.editor, r.reader], `${stringify(v)} is refused`).toEqual([
				false,
				false
			]);
		}
		for (const v of readerOnly) {
			const r = await verdicts(name, v, pattern);
			expect(
				[r.editor, r.reader],
				`${stringify(v)}: only readAui refuses it`
			).toEqual([true, false]);
		}
	});

	it.each(names.filter((n) => OPTIONS[n].root))(
		'%s: only on "$", for the editor and readAui',
		async (name) => {
			const r = await verdicts(name, OPTIONS[name].examples.valid[0], 'amount');
			expect([r.editor, r.reader]).toEqual([false, false]);
			expect(r.errors).toEqual([
				t('aui.errorRootOnly', { pattern: 'amount', option: name })
			]);
		}
	);

	it('refuses a name no option has, in the editor and readAui alike', async () => {
		const r = await verdicts('bogus', true, 'amount');
		expect([r.editor, r.reader]).toEqual([false, false]);
		expect(r.errors).toEqual([
			t('aui.errorUnknownOption', { pattern: 'amount', option: 'bogus' })
		]);
	});

	it('names a select query that does not parse, and where', () => {
		const { errors } = readAui('{"$": {"select": "$["}}');
		expect(errors).toHaveLength(1);
		expect(errors[0]).not.toBe(
			t('aui.errorUnsupportedValue', {
				pattern: '$',
				option: 'select',
				value: '"$["'
			})
		);
	});
});
