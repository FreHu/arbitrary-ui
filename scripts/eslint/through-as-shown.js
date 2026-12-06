// Flags an import of the steps that turn a document into what the page shows (masking,
// unwrapping, resolving `$ref`s) anywhere but core's infer/as-shown.ts. Each host and command
// that wrote its own copy of those steps drifted from the others, and a mask that applied in one
// leaked in another; jscpd can't see it, since each copy is a few lines and differs on purpose.

/** Maps each module, by the end of its specifier, to the names only as-shown.ts may import from it. */
const STEPS = {
	'/values/mask': ['maskValue'],
	'/formats/normalize': ['normalize'],
	'/schema/refs': ['normalizeRefs']
};

/** @type {import('eslint').Rule.RuleModule} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description:
				'Masking, unwrapping and resolving $refs go through core/infer/as-shown.ts.'
		},
		messages: {
			step: '{{name}} is one of the steps that make what the page shows: call core/infer/as-shown.ts (masked, readied, asShown…), so every host and command shows the same.'
		},
		schema: []
	},
	create(context) {
		return {
			ImportDeclaration(node) {
				const from = String(node.source.value).replace(/\.ts$/, '');
				const names = Object.entries(STEPS).find(([end]) =>
					from.endsWith(end)
				)?.[1];
				if (!names) return;
				for (const s of node.specifiers) {
					if (s.type !== 'ImportSpecifier') continue;
					const name =
						s.imported.type === 'Identifier'
							? s.imported.name
							: String(s.imported.value);
					if (names.includes(name))
						context.report({ node: s, messageId: 'step', data: { name } });
				}
			}
		};
	}
};
