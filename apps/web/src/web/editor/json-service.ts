import {
	getLanguageService,
	type CompletionItem,
	type MarkupContent,
	type TextEdit
} from 'vscode-json-languageservice';
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { Text } from '@codemirror/state';
import type { Completion, CompletionResult } from '@codemirror/autocomplete';
import type { Diagnostic } from '@codemirror/lint';
import { hintsSchema } from '@arbitrary-ui/core/infer/hints-schema';
import { HINTS_URI } from './uris';

/**
 * Holds JSON's validation, completion, hovers and formatting, run on the page. It is given no way
 * to fetch: a `$schema` naming a web address gets the JSON Schema drafts the service knows, never a
 * download.
 */
const service = getLanguageService({});
service.configure({
	validate: true,
	allowComments: true,
	schemas: [
		{
			uri: 'inmemory://arbitrary-ui/hints.schema.json',
			fileMatch: [HINTS_URI],
			schema: hintsSchema()
		}
	]
});

/** Sets the longest text completion and hovers parse on each use: they read the whole text each time. */
export const ASSIST_LIMIT = 200_000;

/** Keeps the last document parsed per address, so a hover after a lint parses nothing again. */
const parsed = new Map<
	string,
	{
		text: Text;
		doc: TextDocument;
		json: ReturnType<typeof service.parseJSONDocument>;
	}
>();

function parse(uri: string, text: Text) {
	const last = parsed.get(uri);
	if (last?.text === text) return last;
	const doc = TextDocument.create(uri, 'json', 0, text.toString());
	const entry = { text, doc, json: service.parseJSONDocument(doc) };
	parsed.set(uri, entry);
	return entry;
}

/** Drops what was kept for an editor's address once no editor shows it. */
export function forget(uri: string) {
	parsed.delete(uri);
}

const SEVERITY = ['error', 'error', 'warning', 'info', 'hint'] as const;

/** Lists problems in the JSON text: syntax, and the schema's where one applies. */
export async function problems(uri: string, text: Text): Promise<Diagnostic[]> {
	const { doc, json } = parse(uri, text);
	const found = await service.doValidation(doc, json, {
		comments: 'ignore',
		trailingCommas: 'ignore'
	});
	return found.map((d) => ({
		from: doc.offsetAt(d.range.start),
		to: doc.offsetAt(d.range.end),
		severity: SEVERITY[d.severity ?? 1],
		message: textOf(d.message) ?? ''
	}));
}

/** Turns an LSP snippet's `$1` and `${1:x}` into CodeMirror's `${1}` and `${1:x}`. */
const snippetOf = (s: string) => s.replace(/\$(\d+)/g, '${$1}');

const TYPES: Record<number, string> = {
	5: 'variable',
	10: 'property',
	12: 'constant',
	13: 'enum',
	14: 'keyword'
};

/** Offers what the schema allows at the cursor: property names, values, snippets. */
export async function complete(
	uri: string,
	text: Text,
	at: number,
	snippet: (template: string) => Completion['apply']
): Promise<CompletionResult | null> {
	const { doc, json } = parse(uri, text);
	const list = await service.doComplete(doc, doc.positionAt(at), json);
	if (!list?.items.length) return null;
	let from = at;
	const options = list.items.map((item: CompletionItem): Completion => {
		const edit =
			item.textEdit && 'range' in item.textEdit ? item.textEdit : undefined;
		if (edit) from = Math.min(from, doc.offsetAt(edit.range.start));
		const insert = edit?.newText ?? item.insertText ?? item.label;
		return {
			label: item.label,
			detail: item.detail,
			info: textOf(item.documentation),
			type: TYPES[item.kind ?? 0] ?? 'text',
			apply: item.insertTextFormat === 2 ? snippet(snippetOf(insert)) : insert
		};
	});
	// The service's ranges start at a key's opening quote, which labels leave out: matched here
	// against the text typed so far, quotes dropped.
	const typed = text.sliceString(from, at).replace(/^"/, '').toLowerCase();
	const kept = options.filter((o, i) =>
		(list.items[i].filterText ?? o.label)
			.replace(/^"/, '')
			.toLowerCase()
			.startsWith(typed)
	);
	return kept.length ? { from, options: kept, filter: false } : null;
}

/** Says what the schema says about the value or key at an offset. */
export async function hover(uri: string, text: Text, at: number) {
	const { doc, json } = parse(uri, text);
	const found = await service.doHover(doc, doc.positionAt(at), json);
	if (!found) return null;
	const said = textOf(found.contents);
	if (!said) return null;
	const range = found.range;
	return {
		from: range ? doc.offsetAt(range.start) : at,
		to: range ? doc.offsetAt(range.end) : at,
		text: said
	};
}

/**
 * Lists the edits that reformat the JSON text with 2-space indents. They edit the text, so numbers
 * JSON.parse would round and comments stay as written.
 */
export function formatEdits(uri: string, text: Text) {
	const { doc } = parse(uri, text);
	return service
		.format(doc, undefined, { tabSize: 2, insertSpaces: true })
		.map((e: TextEdit) => ({
			from: doc.offsetAt(e.range.start),
			to: doc.offsetAt(e.range.end),
			insert: e.newText
		}));
}

/** Holds what older hovers give: text, or code in a language. */
type Marked = string | { language: string; value: string };

/** Flattens the service's markdown into the text a reader sees: code marks dropped. */
function textOf(
	c: MarkupContent | Marked | Marked[] | undefined
): string | undefined {
	if (!c) return undefined;
	if (Array.isArray(c)) return c.map(textOf).filter(Boolean).join('\n\n');
	const s = typeof c === 'string' ? c : c.value;
	return s.replace(/`([^`]*)`/g, '$1').trim() || undefined;
}
