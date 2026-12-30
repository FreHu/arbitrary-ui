// Says in what order the app's examples show in the picker. A plugin's examples say their own
// order, and which category theirs follows (examplesFrom's `order`).

/**
 * Lists the app's categories in the order they show, each named for what the reader wants to do with
 * a file. `fixtures` never shows (see exampleGroups): files specs and scripts open by name.
 */
export const CATEGORIES = [
	'getting-started',
	'where-it-runs',
	'tables',
	'options-and-schemas',
	'api-responses',
	'comparisons',
	'charts-and-graphs',
	'logs-and-formats',
	'markdown',
	'messy-data',
	'arbitrary-ui-files',
	'fixtures'
] as const;

type Category = (typeof CATEGORIES)[number];

/** Names the category the picker leaves out: its files stay reachable by link, for specs and scripts. */
export const HIDDEN_CATEGORY: Category = 'fixtures';

/** Lists each category's examples by id, in the order they show; one left out comes after them, alphabetically. */
export const EXAMPLES: Record<Category, readonly string[]> = {
	'getting-started': ['welcome', 'shaping-a-table', 'formulas', 'charts'],
	'where-it-runs': [
		'web-app',
		'vscode',
		'command-line',
		'agent-chat',
		'github-pull-requests',
		'browser-extension',
		'orca',
		'deepseek-harness',
		'in-your-own-page'
	],
	tables: [
		'orders',
		'orders-with-nested-objects',
		'how-values-show',
		'2000-orders',
		'wide-table-with-pinned-columns',
		'csv-export',
		'a-shopify-product-export',
		'bank-statement'
	],
	'options-and-schemas': [
		'orders-with-options-and-css',
		'totals-across-currencies',
		'labels-in-your-language',
		'what-a-json-schema-adds',
		'a-schema-written-from-the-data',
		'one-schema-for-every-month'
	],
	'api-responses': [
		'reading-an-api-response',
		'showing-one-part-of-a-response',
		'webhook-deliveries',
		'an-access-token',
		'ten-levels-deep'
	],
	comparisons: [
		'translations',
		'config-per-environment',
		'api-versions',
		'order-does-not-count',
		'api-responses-and-their-noise',
		'expected-changes'
	],
	'charts-and-graphs': [
		'chart-types',
		'request-timings',
		'a-table-as-a-network',
		'a-network',
		'metro-map',
		'research-network'
	],
	'logs-and-formats': [
		'more-formats',
		'json-lines',
		'access-log',
		'when-errors-happen',
		'rss-feed',
		'junit-report',
		'kubernetes-manifests',
		'python-project'
	],
	markdown: [
		'markdown-basics',
		'a-markdown-table-as-data',
		'github-extras',
		'documentation-sites',
		'obsidian-notes',
		'math',
		'mermaid',
		'other-diagrams',
		'a-report-made-of-embedded-files'
	],
	'messy-data': [
		'csv-values-spreadsheets-damage',
		'config-with-comments',
		'csv-with-gaps',
		'repeated-keys',
		'log-with-stray-lines',
		'database-exports-gone-wrong',
		'guarded-api-response',
		'chunked-response-body'
	],
	'arbitrary-ui-files': [
		'arbitrary-ui-translations',
		'npm-package',
		'npm-package-lock',
		'aui-schema'
	],
	fixtures: []
};
