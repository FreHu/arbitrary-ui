// Says in what order the app's examples show in the picker. A plugin's examples say their own
// order, and which category theirs follows (examplesFrom's `order`).

/** Lists the app's categories in the order they show. */
export const CATEGORIES = [
	'getting-started',
	'tables',
	'objects',
	'comparisons',
	'database-exports',
	'graphs',
	'arbitrary-ui-files',
	'logs',
	'xml',
	'messy-data',
	'markdown'
] as const;

type Category = (typeof CATEGORIES)[number];

/** Lists each category's examples by id, in the order they show; one left out comes after them, alphabetically. */
export const EXAMPLES: Record<Category, readonly string[]> = {
	'getting-started': [
		'welcome',
		'shaping-a-table',
		'formulas',
		'charts',
		'what-tools-get-wrong',
		'reading-an-api-response',
		'values-that-read-themselves',
		'more-charts',
		'more-formats'
	],
	tables: [
		'orders',
		'orders-with-nested-objects',
		'orders-with-exchange-rates',
		'orders-with-options-and-css',
		'large-table',
		'huge-table',
		'wide-export',
		'pinned-columns',
		'orders-with-schema',
		'csv-export',
		'invoices-with-shared-schema',
		'orders-with-inferred-schema',
		'payments-by-method',
		'bank-statement',
		'request-timings'
	],
	objects: [
		'ten-levels-deep',
		'kubernetes-manifests',
		'python-project',
		'api-response-with-components',
		'one-part-of-a-response',
		'webhook-deliveries'
	],
	comparisons: [
		'translations',
		'environment-config',
		'api-versions',
		'appsettings',
		'dependency-upgrade',
		'price-list-changes',
		'payroll-runs',
		'pipeline-config-reordered',
		'orders-and-invoices-in-three-languages',
		'api-responses-without-rules',
		'api-responses-with-comparison-rules'
	],
	'database-exports': ['mongodb-export'],
	graphs: [
		'character-network',
		'volunteer-network',
		'metro-map',
		'research-network',
		'flights'
	],
	'arbitrary-ui-files': [
		'arbitrary-ui-translations',
		'npm-package',
		'npm-package-lock',
		'aui-schema'
	],
	logs: ['json-lines', 'access-log'],
	xml: ['rss-feed', 'junit-report'],
	'messy-data': [
		'problem-child',
		'aliases-that-expand-to-billions',
		'cut-short-query-results',
		'base64-from-a-database',
		'images-damaged-in-export',
		'guarded-api-response',
		'chunked-response-body',
		'config-with-comments',
		'repeated-keys',
		'csv-with-gaps',
		'log-with-stray-lines'
	],
	markdown: [
		'commonmark-and-tables',
		'github-extras',
		'math',
		'mermaid',
		'other-diagrams',
		'obsidian-notes',
		'documentation-sites',
		'stock-movements-table',
		'release-check-report'
	]
};
