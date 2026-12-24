// Finds the JSON Schema a data file goes by, named in the file itself or in an aui file beside it, and tells
// one in the opened folder from one on the web.
import { createScanner } from 'jsonc-parser';
import { ScanErrors, Token } from '../infer/formats/json-tokens';
import { readerKindOf } from '../infer/file-names';
import { localPath } from '../infer/guards';
import { webAddress } from '../infer/schema/schema-refs';
import { baseName } from './file-name';
import { schemaInAui, type SchemaInAui } from './schema-in-aui';

/** Describes the schema named for a data file: at most one of `path` and `url`, neither for one out of reach. */
export interface NamedSchema {
	/** Holds what the file that names it says, as written there. */
	written: string;
	/** Holds its path from the data's folder: beside the data, or below. */
	path?: string;
	/** Holds its address on the web. */
	url?: string;
	/** Says which aui file names it, where the data itself doesn't. */
	by?: { kind: 'own' | 'folder'; entry?: number };
}

/** Holds a data file and the aui files beside it: what can name its schema. */
export interface NamesSchema {
	name?: string;
	/** Holds the data's text, or its start. */
	text: string;
	/** Holds the text of its own aui file, and of its folder's `aui.json`. */
	auiText?: string;
	folderAuiText?: string;
}

/**
 * Lists the schemas named for a data file, by when each counts: `first`, the data's own and then its own aui
 * file's, before the one beside it by name; `last`, its folder's, after that one.
 */
export function schemasNamed({
	name,
	text,
	auiText,
	folderAuiText
}: NamesSchema): { first: NamedSchema[]; last?: NamedSchema } {
	const own = namedSchema(text, name);
	const inAui = (kind: 'own' | 'folder', aui: string | undefined) => {
		const found: SchemaInAui | undefined =
			name === undefined ? undefined : schemaInAui(aui, baseName(name));
		const schema = found && schemaAt(found.written);
		if (!schema) return undefined;
		const { entry } = found;
		return { ...schema, by: { kind, ...(entry !== undefined && { entry }) } };
	};
	const last = inAui('folder', folderAuiText);
	return {
		first: [own, inAui('own', auiText)].filter((s) => s !== undefined),
		...(last && { last })
	};
}

/**
 * Limits how far into a text a schema is looked for, in characters. Hosts read the start of a file for it:
 * one that took more of the text than another would find a schema the other doesn't.
 */
export const SCHEMA_WITHIN = 4096;

/**
 * Finds the schema named in the start of `text`, the text of the file `name`: a JSON file's `"$schema"` at its
 * top level, or a YAML file's, or the comment its editors read (`# yaml-language-server: $schema=…`).
 * Undefined for none, and for an address at json-schema.org: that names a draft, which the validator knows.
 */
export function namedSchema(
	text: string,
	name?: string
): NamedSchema | undefined {
	const start = text.slice(0, SCHEMA_WITHIN).replace(/^\uFEFF/, '');
	const kind = name === undefined ? undefined : readerKindOf(name);
	if (kind && kind !== 'json' && kind !== 'yaml') return undefined;
	// YAML may be written as JSON.
	const written = (
		namedInJson(start) ?? (kind === 'yaml' ? namedInYaml(start) : undefined)
	)?.trim();
	return written ? schemaAt(written) : undefined;
}

/** Tells where the schema named as `written` is; undefined for a draft's address at json-schema.org. */
function schemaAt(written: string): NamedSchema | undefined {
	const url = webAddress(written);
	if (url)
		return new URL(url).hostname === 'json-schema.org'
			? undefined
			: { written, url };
	const path = localPath(written.replace(/#$/, ''));
	return path === undefined ? { written } : { written, path };
}

/** Finds `"$schema"` among the top object's own keys: not in a comment, nor deeper in the data. */
function namedInJson(text: string): string | undefined {
	const scanner = createScanner(text, true);
	if (scanner.scan() !== Token.OpenBrace) return undefined;
	let depth = 1;
	for (let kind = scanner.scan(); kind !== Token.EOF; kind = scanner.scan()) {
		if (kind === Token.OpenBrace || kind === Token.OpenBracket) depth++;
		else if (kind === Token.CloseBrace || kind === Token.CloseBracket) {
			if (--depth === 0) return undefined;
		} else if (
			depth === 1
			&& kind === Token.String
			&& scanner.getTokenValue() === '$schema'
			&& scanner.scan() === Token.Colon
		)
			// A value cut off by the end of the start read is no address.
			return scanner.scan() === Token.String
				&& scanner.getTokenError() === ScanErrors.None
				? scanner.getTokenValue()
				: undefined;
	}
	return undefined;
}

/** Matches the comment a YAML file names its schema in, for editors. */
const YAML_COMMENT =
	/^#\s*(?:yaml-language-server\s*:\s*\$schema\s*=|\$schema\s*:)\s*(\S+)/;
/** Matches a `$schema` key at the start of a line, where only the top level's keys are. */
const YAML_KEY = /^(["']?)\$schema\1\s*:\s+(.+)$/;
/** Matches a YAML text in quotes, or up to a comment. */
const YAML_TEXT = /^(?:"([^"]*)"|'([^']*)'|([^"'#]\S*))/;

function namedInYaml(text: string): string | undefined {
	const lines = text.split(/\r?\n/);
	// The last line may be cut.
	if (text.length >= SCHEMA_WITHIN) lines.pop();
	let key: string | undefined;
	for (const line of lines) {
		const comment = YAML_COMMENT.exec(line);
		if (comment) return comment[1];
		const value = YAML_KEY.exec(line)?.[2];
		const m = value === undefined ? null : YAML_TEXT.exec(value);
		if (m) key ??= m[1] ?? m[2] ?? m[3];
	}
	return key;
}
