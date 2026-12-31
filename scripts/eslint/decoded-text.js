// Flags a file read as text by anything but core's textIn (input/text-in.ts): a Blob's own `text()`, a
// FileReader's `readAsText`, Node's `readFile` with an encoding. Each knows UTF-8 alone, or a byte-order mark at
// best. An aui file read so passes for broken JSON, and one that doesn't read sets no masks. It was fixed host
// by host three times, and the next host had it again.

const BLOBS = new Set(['Blob', 'File']);

/** @param {import('typescript').Type} type @returns {boolean} */
const isBlob = (type) =>
	type.isUnion()
		? type.types.some(isBlob)
		: BLOBS.has(type.getSymbol()?.name ?? '');

/** @type {import('eslint').Rule.RuleModule} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description: 'A file’s text is read through core/input/text-in.ts.'
		},
		messages: {
			blob: 'Read it with textOfBlob from core/input/text-in.ts: {{name}}() misreads a file that isn’t UTF-8.',
			node: 'Read the bytes and take textIn from core/input/text-in.ts of them: {{name}} with an encoding misreads a file in another.'
		},
		schema: []
	},
	create(context) {
		const services = context.sourceCode.parserServices;
		const checker = services?.program?.getTypeChecker();
		return {
			/** @param {any} node */
			CallExpression(node) {
				const { callee } = node;
				const name =
					callee.type === 'MemberExpression'
						? callee.property.name
						: callee.name;
				const report = (/** @type {string} */ messageId) =>
					context.report({ node, messageId, data: { name } });
				if (/^readFile(Sync)?$/.test(name)) {
					const how = node.arguments[1];
					const encoding =
						how?.type === 'ObjectExpression'
							? how.properties.some(
									(/** @type {any} */ p) => p.key?.name === 'encoding'
								)
							: typeof how?.value === 'string';
					if (encoding) report('node');
				} else if (name === 'readAsText' && callee.type === 'MemberExpression')
					report('blob');
				else if (
					name === 'text'
					&& callee.type === 'MemberExpression'
					&& checker
				) {
					const of = services.esTreeNodeToTSNodeMap.get(callee.object);
					if (
						of
						&& isBlob(checker.getNonNullableType(checker.getTypeAtLocation(of)))
					)
						report('blob');
				}
			}
		};
	}
};
