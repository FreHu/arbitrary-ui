// Flags a Svelte event attribute or `on*` prop given a function that returns a promise: a rejection
// nobody handles, so the click does nothing. typescript-eslint's no-misused-promises doesn't
// see Svelte's attributes. Start the work through inBackground (viewer/render/in-background.ts)
// or handle it in the function.

/** @param {import('typescript').Type} type */
function isThenable(type) {
	if (type.isUnion()) return type.types.some(isThenable);
	return type.getProperty('then') !== undefined;
}

/**
 * @param {import('typescript').TypeChecker} checker
 * @param {import('typescript').Type} type
 */
function returnsPromise(checker, type) {
	const parts = type.isUnion() ? type.types : [type];
	return parts.some((t) =>
		t
			.getCallSignatures()
			.some((s) => isThenable(checker.getReturnTypeOfSignature(s)))
	);
}

/** @type {import('eslint').Rule.RuleModule & { meta: { docs: { requiresTypeChecking: true } } }} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description:
				'An on* attribute or prop must not be given a function that returns a promise.',
			// Read by eslint.fast.config.js, which leaves out what needs types.
			requiresTypeChecking: true
		},
		messages: {
			promise:
				'{{name}} gets a function that returns a promise: its rejection goes unseen. Start it with inBackground(…), or handle the failure inside.'
		},
		schema: []
	},
	create(context) {
		const services = context.sourceCode.parserServices;
		if (!services?.program || !services.esTreeNodeToTSNodeMap) return {};
		const checker = services.program.getTypeChecker();
		/**
		 * @param {import('estree').Node} node
		 * @param {string} name
		 * @param {import('estree').Node | undefined} expression
		 */
		const check = (node, name, expression) => {
			if (!/^on[a-z]/.test(name) || !expression) return;
			const tsNode = services.esTreeNodeToTSNodeMap.get(expression);
			if (!tsNode) return;
			if (returnsPromise(checker, checker.getTypeAtLocation(tsNode)))
				context.report({
					node,
					messageId: 'promise',
					data: { name }
				});
		};
		return {
			/** @param {any} node */
			SvelteAttribute(node) {
				const value = node.value.length === 1 ? node.value[0] : undefined;
				if (value?.type === 'SvelteMustacheTag')
					check(node, node.key.name, value.expression);
			},
			/** @param {any} node */
			SvelteShorthandAttribute(node) {
				check(node, node.key.name, node.value);
			}
		};
	}
};
