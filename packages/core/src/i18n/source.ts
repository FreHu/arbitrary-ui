import { isMap, isScalar, parseDocument, visit, type Node } from 'yaml';

/** Matches words YAML 1.1 (PyYAML, older tools) reads as booleans or null: `no:` becomes the key `false`. */
const YAML_1_1_WORDS = /^(y|n|yes|no|on|off|true|false|null|~)$/i;

/**
 * Reads a catalog's source as translators write it, `en.yaml`: messages grouped in sections (`app:`,
 * `chart:`), comments for context, long messages over several lines. `scripts/i18n.ts` writes
 * the `en.json` the app reads, keys flattened back to `app.empty`.
 *
 * Every message is quoted or a block (`|`, `>`): unquoted, YAML reads an ICU message's leading
 * `{` as a mapping and ` #` as the start of a comment, and cuts the message short without a word.
 */

export function catalogFromYaml(text: string): {
	messages: Record<string, string>;
	errors: string[];
} {
	const doc = parseDocument(text);
	const errors = doc.errors.map((e) => e.message);
	const line = (node: Node) =>
		node.range ? text.slice(0, node.range[0]).split('\n').length : 0;
	visit(doc, {
		Scalar(key, node) {
			if (key === 'value' && node.type === 'PLAIN')
				errors.push(
					`line ${line(node)}: quote the message, or write it as a block (| or >)`
				);
			if (
				key === 'key'
				&& node.type === 'PLAIN'
				&& YAML_1_1_WORDS.test(String(node.source))
			)
				errors.push(
					`line ${line(node)}: quote the key '${String(node.source)}', which YAML 1.1 tools read as true, false or null`
				);
		}
	});
	// Refused messages are left out, so the language before this one shows instead of a cut message.
	const messages: Record<string, string> = {};
	const flatten = (node: unknown, prefix: string) => {
		if (!isMap(node)) {
			errors.push(`${prefix || 'the file'}: expected sections of messages`);
			return;
		}
		for (const pair of node.items) {
			const name = `${prefix}${String(isScalar(pair.key) ? pair.key.value : pair.key)}`;
			const value = pair.value;
			if (isScalar(value) && typeof value.value === 'string') {
				if (value.type !== 'PLAIN') messages[name] = value.value;
			} else if (isMap(value) && value.flow)
				errors.push(
					`line ${line(value)}: quote the message: unquoted, YAML reads its { as a mapping`
				);
			else if (isMap(value)) flatten(value, `${name}.`);
			else errors.push(`${name}: expected a message or a section`);
		}
	};
	if (doc.contents) flatten(doc.contents, '');
	return { messages, errors };
}
