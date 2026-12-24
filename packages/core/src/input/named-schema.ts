// Finds the JSON Schema a data file names itself, and tells one in the opened folder from one on the web.
import { createScanner } from 'jsonc-parser';
import { ScanErrors, Token } from '../infer/formats/json-tokens';
import { readerKindOf } from '../infer/file-names';
import { localPath } from '../infer/guards';
import { webAddress } from '../infer/schema/schema-refs';

/** Describes the schema a data file names: at most one of `path` and `url`, neither for one out of reach. */
export interface NamedSchema {
	/** Holds what the file says, as written there. */
	written: string;
	/** Holds its path from the data's folder: beside the data, or below. */
	path?: string;
	/** Holds its address on the web. */
	url?: string;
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
	if (!written) return undefined;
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
