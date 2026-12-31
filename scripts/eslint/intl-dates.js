// Flags a date formatted past core's dateFormat (i18n/intl.ts): a bare `Intl.DateTimeFormat`, or a Date's
// `toLocaleDateString` or `toLocaleTimeString`. Each writes in the locale's own calendar (Thai reads 2569,
// Persian 1405) over data that is Gregorian, so a date filter's field once refused the date it wrote itself.
// Asking the formatter what it resolves to (`resolvedOptions()`: the reader's zone, their locale) writes no date.

const DATE_METHODS = /^toLocale(Date|Time)String$/;

/** @type {import('eslint').Rule.RuleModule} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description: 'A date is formatted through core/i18n/intl.ts dateFormat.'
		},
		messages: {
			bare: 'Format dates with dateFormat from core/i18n/intl.ts: {{name}} writes in the locale’s own calendar, not the data’s.'
		},
		schema: []
	},
	create(context) {
		/** @param {any} node */
		const check = (node) => {
			const { callee, parent } = node;
			if (callee.type !== 'MemberExpression') return;
			const { object, property } = callee;
			const constructs =
				object.name === 'Intl' && property.name === 'DateTimeFormat';
			const asksOnly =
				parent.type === 'MemberExpression'
				&& parent.property.name === 'resolvedOptions';
			if (constructs ? !asksOnly : DATE_METHODS.test(property.name))
				context.report({
					node,
					messageId: 'bare',
					data: {
						name: constructs ? 'Intl.DateTimeFormat' : `${property.name}()`
					}
				});
		};
		return { NewExpression: check, CallExpression: check };
	}
};
