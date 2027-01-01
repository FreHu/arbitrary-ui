import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';
import decodedText from './scripts/eslint/decoded-text.js';
import intlDates from './scripts/eslint/intl-dates.js';
import noPromiseHandler from './scripts/eslint/no-promise-handler.js';
import throughAsShown from './scripts/eslint/through-as-shown.js';

/** Holds the repo's own rules, one plugin object every block that uses them shares. */
const local = {
	rules: {
		'decoded-text': decodedText,
		'intl-dates': intlDates,
		'no-promise-handler': noPromiseHandler,
		'through-as-shown': throughAsShown
	}
};

/** Keeps Node's code out of what runs in a page. */
const nodeOnly = {
	group: ['@arbitrary-ui/node', '**/node/src/**'],
	message: 'node/ is for the CLI and the VS Code host: this runs in a page.'
};

/** Keeps the example library out of builds that are one file, and out of the tag. */
const exampleLibrary = {
	name: '@arbitrary-ui/shipped/examples',
	message:
		'only the web app lists examples: a single-file build would carry them all inlined, and the tag has nowhere to list them.'
};

/** Keeps a host from putting a change into its text a second way. */
const oneTextChange = {
	name: '@arbitrary-ui/core/infer/text-shift',
	importNames: ['rangeAfter'],
	message:
		'Put a TextChange into the text with changedText (core/infer/text-shift.ts).'
};

/** Has a rename in the data followed one way, whenever a host writes the aui file. */
const oneRename = {
	name: '@arbitrary-ui/core/infer/aui-rename',
	importNames: ['followRename'],
	message:
		'Follow a rename with followed or RenamesMade (core/infer/waiting-renames.ts).'
};

/** Has a field's heading come from one place, which looks up what the options call it. */
const oneHeading = {
	name: '@arbitrary-ui/core/infer/keys',
	importNames: ['humanizeKey'],
	message:
		'Head a field with fieldLabel or fieldLabels (render/field-label.ts).'
};

/** Has every host make a page one way: masks, refusals, the files that go and what is said are decided there. */
const onePage = [
	{
		name: '@arbitrary-ui/viewer/export/page',
		importNames: ['exportParts'],
		message:
			'Make a page with makePage or pageParts (viewer/export/export-page.ts), of a DocumentToExport.'
	},
	{
		name: '@arbitrary-ui/viewer/export/download',
		importNames: ['downloadPage'],
		message:
			'Save a page with exportDocument (viewer/export/export-document.ts), of a DocumentToExport.'
	}
];

/** Lists what core may not import: nothing above it. */
const aboveCore = [
	{
		group: [
			'@arbitrary-ui/viewer',
			'@arbitrary-ui/music',
			'@arbitrary-ui/images',
			'@arbitrary-ui/video',
			'@arbitrary-ui/pdf',
			'@arbitrary-ui/math',
			'@arbitrary-ui/diagrams',
			'@arbitrary-ui/spreadsheets',
			'@arbitrary-ui/parquet',
			'@arbitrary-ui/shipped',
			'**/music/src/**',
			'**/images/src/**',
			'**/video/src/**',
			'**/pdf/src/**',
			'**/math/src/**',
			'**/diagrams/src/**',
			'**/spreadsheets/src/**',
			'**/parquet/src/**',
			'**/shipped/src/**',
			'@arbitrary-ui/examples',
			'@arbitrary-ui/web',
			'@arbitrary-ui/chrome',
			'@arbitrary-ui/element',
			'arbitrary-ui-vscode',
			'**/viewer/src/**',
			'**/examples/src/**',
			'**/apps/**',
			'@arbitrary-ui/node',
			'**/node/src/**'
		],
		message:
			'core depends on nothing above it, and runs in a page: not on Node.'
	}
];

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

const NO_JSON_STRINGIFY = {
	object: 'JSON',
	property: 'stringify',
	message:
		'Use stringify from @arbitrary-ui/core/infer/json: it writes a BigInt where JSON.stringify throws.'
};

const NO_JSON_PARSE = {
	object: 'JSON',
	property: 'parse',
	message:
		'Use parseJson or parseStrictJson from @arbitrary-ui/core/infer/json: JSON.parse rounds integers past 2^53.'
};

/** Refuses a second memory of what was worked out of a column, whose key forgets what the result goes by. */
const NO_COLUMN_CACHE = {
	selector:
		"NewExpression[callee.name='WeakMap'] > TSTypeParameterInstantiation:has(> TSTypeReference.params:last-child[typeName.name='Map']) TSArrayType[elementType.typeName.name='Row']",
	message:
		'Remember it with perColumn (core/infer/per-column.ts), whose key has all the result goes by.'
};

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	// Working files, ignored by the global git ignore rather than this repo's,
	// and the built Orca plugin a release commits (scripts/release.ts), minified as built.
	{
		ignores: [
			'.scratch/',
			'scripts/screenshots/lib/',
			'apps/orca/plugin/',
			// PapaParse as the product used it, the oracle papaparse-oracle.spec.ts compares with
			'packages/core/src/vendor/papaparse/oracle-5.7.2.js'
		]
	},
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	// Turns off the one recommended rule a formatter decides: it would fail on how ours breaks a
	// line before `[`.
	{ rules: { 'no-unexpected-multiline': 'off' } },
	{
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node,
				chrome: 'readonly'
			}
		},
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off',
			// A choice between more than two outcomes reads better as ifs or a lookup table.
			'no-nested-ternary': 'error',
			eqeqeq: ['error', 'smart'],
			'no-var': 'error',
			'object-shorthand': 'error',
			'prefer-template': 'error',
			'no-else-return': 'error',
			'no-lonely-if': 'error',
			'no-unneeded-ternary': 'error',
			'no-useless-rename': 'error',
			'no-return-assign': 'error',
			// No text becomes code: docs/security.md says so of formulas.
			'no-eval': 'error',
			'no-implied-eval': 'error',
			'no-new-func': 'error',
			'prefer-object-spread': 'error',
			'logical-assignment-operators': 'error',
			'no-unused-expressions': 'error',
			'default-case-last': 'error',
			'max-depth': ['error', 4]
		}
	},
	{
		// Svelte's `let { … } = $props()` can't be const; svelte/prefer-const knows that.
		files: ['**/*.ts', '**/*.js'],
		rules: { 'prefer-const': 'error' }
	},
	{
		files: ['**/*.svelte'],
		rules: { 'svelte/prefer-const': 'error' }
	},
	{
		// Svelte rules beyond the recommended set. Left out on purpose:
		// - require-optimized-style-attribute: Svelte 5 writes every style attribute as one string, so
		//   only style: directives update per property, and prefer-style-directive asks for those.
		// - no-add-event-listener: some listeners here are native on purpose, to run before the ones
		//   Svelte attaches at the root (ObjectView's field menu).
		// - prefer-derived-over-derived-by: `$derived.by(() => …)` may read what is declared after it,
		//   a field the constructor sets or a const further down; TypeScript rejects that in `$derived(…)`.
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		rules: {
			'svelte/prefer-style-directive': 'error',
			'svelte/prefer-attribute-interpolation': 'error',
			'svelte/prefer-class-directive': 'error',
			'svelte/no-bind-value-on-checkable-inputs': 'error',
			'svelte/no-conflicting-module-names': 'error',
			'svelte/no-nested-style-tag': 'error',
			'svelte/valid-style-parse': 'error',
			'svelte/require-event-prefix': 'error'
		}
	},
	{
		// Runs the rules that need types on everything a tsconfig includes. Of the plain scripts, only the
		// extension's that apps/chrome/tsconfig.json checks; the site's and dev-reload.js have none.
		files: [
			'**/*.ts',
			'**/*.svelte',
			'apps/chrome/public/hook.js',
			'apps/chrome/public/relay.js',
			'apps/chrome/public/background.js'
		],
		// Uses the same options as components get below: different ones start a second, slower project service.
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				tsconfigRootDir: import.meta.dirname
			}
		},
		rules: {
			// Sees by its type a string handed to setTimeout from elsewhere, too.
			'no-implied-eval': 'off',
			'@typescript-eslint/no-implied-eval': 'error',
			'@typescript-eslint/no-unnecessary-type-assertion': 'error',
			// `[object Object]` in a cell or a tooltip: objects go through stringify or rawText.
			'@typescript-eslint/no-base-to-string': 'error',
			// A rejection nobody handles fails silently: `await` it or `.catch` it. `void` doesn't
			// count: it was how most failures went unseen. VS Code's Thenables count too.
			'@typescript-eslint/no-floating-promises': [
				'error',
				{
					ignoreVoid: false,
					checkThenables: true,
					// Lists what can't fail, or says so itself.
					allowForKnownSafeCalls: [
						{
							from: 'package',
							package: 'svelte',
							name: ['tick', 'unmount']
						},
						{
							from: 'package',
							package: '@sveltejs/kit',
							name: 'goto'
						},
						{
							from: 'package',
							package: 'node:test',
							name: ['test', 'describe']
						},
						{
							from: 'package',
							package: 'vscode',
							name: [
								'showInformationMessage',
								'showWarningMessage',
								'showErrorMessage'
							]
						},
						{
							from: 'file',
							path: 'packages/viewer/src/render/clipboard.ts',
							name: ['copyText', 'copyFormats', 'copyImage']
						}
					]
				}
			],
			'@typescript-eslint/no-misused-promises': 'error'
		}
	},
	{
		// Specs run the extension's plain scripts, which can't be imported, on stand-in globals.
		files: ['**/*.spec.ts', 'scripts/**'],
		rules: {
			'no-new-func': 'off',
			'@typescript-eslint/no-implied-eval': 'off'
		}
	},
	{
		// The app asks in its own dialogs (ask.svelte.ts). The browser's look foreign, and closing one gives the
		// window its focus back, which lists the open folder again.
		files: ['apps/web/src/**'],
		rules: { 'no-alert': 'error' }
	},
	{
		// Files on disk change under the page: one gone since it was listed mustn't sink the rest.
		files: ['apps/web/src/web/workspace/**'],
		rules: {
			'no-restricted-syntax': [
				'error',
				{
					selector:
						"CallExpression[callee.object.name='Promise'][callee.property.name='all']",
					message:
						'Read files with settleAll (core/input/settle.ts): one that fails is listed, the rest still arrive.'
				}
			]
		}
	},
	{
		// Applies no-misused-promises to what it can't see: Svelte's on* attributes and props.
		files: ['**/*.svelte'],
		plugins: { local },
		rules: { 'local/no-promise-handler': 'error' }
	},
	{
		// What the page shows is made in one place (core/infer/as-shown.ts); specs test the steps alone.
		files: ['packages/*/src/**', 'apps/*/src/**', 'scripts/**'],
		ignores: ['packages/core/src/infer/as-shown.ts', '**/*.spec.ts'],
		plugins: { local },
		rules: { 'local/through-as-shown': 'error' }
	},
	{
		// A date is written in the data's calendar, whatever the reader's locale has: core's dateFormat alone.
		files: ['{packages,apps}/*/src/**/*.{ts,svelte}'],
		ignores: ['**/*.spec.ts', 'packages/core/src/i18n/**'],
		plugins: { local },
		rules: { 'local/intl-dates': 'error' }
	},
	{
		// A file beside the data is in any encoding the data may be in: core decodes it, for every host.
		files: ['{packages,apps}/*/src/**/*.{ts,svelte}'],
		ignores: ['**/*.spec.ts', '**/*-testing.ts'],
		plugins: { local },
		rules: { 'local/decoded-text': 'error' }
	},
	{
		// The viewer may stand on someone else's page: what a reader picks goes to the store its host gives.
		files: ['packages/!(core)/src/**/*.{ts,svelte}'],
		ignores: [
			'**/*.spec.ts',
			'**/*-testing.ts',
			'packages/viewer/src/settings.svelte.ts',
			'packages/viewer/src/render/browser-setup.ts'
		],
		rules: {
			'no-restricted-syntax': [
				'error',
				NO_COLUMN_CACHE,
				...[
					'ImportDeclaration[source.value=/input\\u002Fstorage(\\.ts)?$/] > ImportSpecifier[imported.name=/^(load|loadJson|save|trySave|remove|removeStarting)$/]',
					'ImportDeclaration[source.value=/input\\u002Fstorage(\\.ts)?$/] > ImportNamespaceSpecifier',
					'Identifier[name=/^(localStorage|sessionStorage)$/]'
				].map((selector) => ({
					selector,
					message:
						'Keep what the reader picks through picks() (viewer/render/picks.svelte.ts): the page’s storage may be someone else’s.'
				}))
			]
		}
	},
	{
		// Base64 is written in two spellings, and atob reads one of them.
		files: ['{packages,apps}/*/src/**/*.{ts,svelte}'],
		ignores: [
			'**/*.spec.ts',
			'**/*-testing.ts',
			'packages/core/src/infer/formats/base64.ts',
			// Imports nothing: plain Node scripts load it directly.
			'packages/core/src/license/key.ts'
		],
		rules: {
			'no-restricted-globals': [
				'error',
				{
					name: 'atob',
					message:
						'Use base64ToBytes or base64ToBinary (core/infer/formats/base64.ts), or decodedStart (encoded.ts) for a cut text.'
				}
			]
		}
	},
	{
		files: ['packages/core/src/infer/**'],
		ignores: ['**/*.spec.ts', 'packages/core/src/infer/per-column.ts'],
		rules: { 'no-restricted-syntax': ['error', NO_COLUMN_CACHE] }
	},
	{
		// A value read from a file may hold a BigInt (an integer past 2^53), and JSON.stringify throws on
		// one. Specs, benchmarks and test helpers write their own fixtures.
		files: ['{packages,apps}/*/src/**/*.{ts,svelte}'],
		ignores: [
			'**/*.spec.ts',
			'**/*.bench.ts',
			'**/*-testing.ts',
			// The landing page writes only its own made-up data, and core would add to what it loads first.
			'apps/web/src/routes/+page.svelte',
			'apps/web/src/routes/descent.ts',
			'apps/web/src/routes/live-log.ts',
			// The build's config runs it in Node as it is, which can't load core's modules.
			'apps/orca/src/plugin-files.ts'
		],
		rules: { 'no-restricted-properties': ['error', NO_JSON_STRINGIFY] }
	},
	{
		// In a shadow root (the <arbitrary-ui> tag, DeepSeek Harness) the document sees only the root's
		// host as focused. A second list for one rule replaces the first: both are in it.
		files: ['packages/*/src/**/*.{ts,svelte}'],
		ignores: ['**/*.spec.ts', '**/*.bench.ts', '**/*-testing.ts'],
		rules: {
			'no-restricted-properties': [
				'error',
				NO_JSON_STRINGIFY,
				{
					object: 'document',
					property: 'activeElement',
					message:
						'Use activeElement() (viewer/render/active-element) or focusedNear(node) (render/shadow): in a shadow root the document sees only its host.'
				}
			]
		}
	},
	{
		// Where a document's data is read, long IDs stay whole. This block's list replaces the ones
		// above for these files, none of which has a document to ask for its focus.
		files: ['packages/core/src/infer/formats/**/*.ts', 'apps/cli/src/**/*.ts'],
		ignores: ['**/*.spec.ts', '**/*.bench.ts', '**/*-testing.ts'],
		rules: {
			'no-restricted-properties': ['error', NO_JSON_STRINGIFY, NO_JSON_PARSE]
		}
	},
	{
		// A file beside the data is in any encoding the data may be in.
		files: ['packages/core/src/input/**'],
		ignores: ['**/*.spec.ts'],
		rules: {
			'no-restricted-syntax': [
				'error',
				{
					selector:
						"NewExpression[callee.name='TextDecoder'][arguments.length=0]",
					message:
						'Use textIn from input/text-in.ts: a bare TextDecoder reads UTF-16 as broken text.'
				}
			]
		}
	},
	{
		// Applies only outside components: `value = $bindable()` marks a prop bindable, it isn't a default.
		files: ['**/*.ts'],
		rules: { '@typescript-eslint/no-useless-default-assignment': 'error' }
	},
	{
		// Dependencies run one way: core <- viewer <- plugins (music) <- shipped <- apps. A package never
		// reaches up or sideways.
		files: ['packages/core/src/**'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [...aboveCore]
				}
			]
		}
	},
	{
		// infer/ reads the reader's language from i18n/, so i18n/ takes nothing from infer/. This block's
		// rule replaces the one above for these files, so it repeats it.
		files: ['packages/core/src/i18n/**'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						...aboveCore,
						{
							group: ['../infer/*', '@arbitrary-ui/core/infer/*'],
							message: 'i18n/ takes nothing from infer/: infer/ imports i18n/.'
						}
					]
				}
			]
		}
	},
	{
		// The viewer's own code needs the core only; examples are its specs' fixtures. It names no plugin.
		files: ['packages/viewer/src/**'],
		ignores: ['**/*.spec.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [
								'@arbitrary-ui/music',
								'@arbitrary-ui/images',
								'@arbitrary-ui/video',
								'@arbitrary-ui/pdf',
								'@arbitrary-ui/math',
								'@arbitrary-ui/diagrams',
								'@arbitrary-ui/spreadsheets',
								'@arbitrary-ui/parquet',
								'@arbitrary-ui/shipped',
								'**/music/src/**',
								'**/images/src/**',
								'**/video/src/**',
								'**/pdf/src/**',
								'**/math/src/**',
								'**/diagrams/src/**',
								'**/spreadsheets/src/**',
								'**/parquet/src/**',
								'**/shipped/src/**',
								'@arbitrary-ui/examples',
								'@arbitrary-ui/web',
								'@arbitrary-ui/chrome',
								'@arbitrary-ui/element',
								'arbitrary-ui-vscode',
								'**/examples/src/**',
								'**/apps/**',
								'@arbitrary-ui/node',
								'**/node/src/**'
							],
							message: 'viewer depends on core alone (examples only in specs).'
						}
					]
				}
			]
		}
	},
	{
		// Builds with no example library: the exported page, the VS Code webview and the CLI are single
		// files, which would carry every plugin's examples inlined; the tag has nowhere to list them.
		// Only the web app's library lists them.
		files: [
			'apps/web/src/export/**',
			'apps/vscode/src/**',
			'apps/orca/src/**',
			'apps/chat/src/**',
			'apps/dsh/src/**',
			'apps/cli/src/**',
			'apps/element/src/**'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [exampleLibrary]
				}
			]
		}
	},
	{
		// Of those builds, the ones that run in a page. This block's rule replaces the one above for these
		// files, so it repeats it. Left out: apps/dsh, whose host half runs in Node beside its page half.
		files: [
			'apps/web/src/export/**',
			'apps/vscode/src/webview/**',
			'apps/orca/src/**',
			'apps/chat/src/**',
			'apps/element/src/**'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{ paths: [exampleLibrary], patterns: [nodeOnly] }
			]
		}
	},
	{
		files: ['apps/web/src/**', 'apps/chrome/src/**'],
		ignores: ['apps/web/src/export/**'],
		rules: { 'no-restricted-imports': ['error', { patterns: [nodeOnly] }] }
	},
	{
		// A host puts a change into its text one way. The rule under its own name adds to the blocks above,
		// where a second list of the plain one would replace theirs.
		files: ['apps/*/src/**/*.{ts,svelte}'],
		// The chat places many changes at once in a newer text, to say which of them clash.
		ignores: ['apps/chat/src/draft.ts'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{ paths: [oneTextChange, oneRename, ...onePage] }
			]
		}
	},
	{
		files: ['packages/viewer/src/**/*.{ts,svelte}'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{ paths: [oneRename, oneHeading] }
			]
		}
	},
	{
		// VS Code changes an aui file one way, and saves it (aui-file.ts). Under the same rule name as the
		// block above, which this one replaces for these files, so it repeats it.
		files: ['apps/vscode/src/**/*.{ts,svelte}'],
		ignores: ['apps/vscode/src/aui-file.ts', '**/*.spec.ts'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{
					paths: [
						oneTextChange,
						oneRename,
						...onePage,
						{
							name: '@arbitrary-ui/core/infer/aui-edit',
							importNames: ['editAui'],
							message:
								'Change an aui file through writeAui (aui-file.ts), which saves it.'
						}
					]
				}
			]
		}
	},
	{
		// What the apps build on takes nothing from them.
		files: ['packages/shipped/src/**', 'packages/examples/src/**'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						nodeOnly,
						{
							group: [
								'@arbitrary-ui/web',
								'@arbitrary-ui/chrome',
								'@arbitrary-ui/element',
								'arbitrary-ui-vscode',
								'**/apps/**'
							],
							message: 'packages take nothing from the apps.'
						}
					]
				}
			]
		}
	},
	{
		// A plugin builds on core and the viewer, not on the build that ships it nor on the apps.
		files: [
			'packages/music/src/**',
			'packages/images/src/**',
			'packages/video/src/**',
			'packages/pdf/src/**',
			'packages/math/src/**',
			'packages/diagrams/src/**',
			'packages/spreadsheets/src/**',
			'packages/parquet/src/**'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [
								'@arbitrary-ui/shipped',
								'@arbitrary-ui/examples',
								'@arbitrary-ui/web',
								'@arbitrary-ui/chrome',
								'@arbitrary-ui/element',
								'arbitrary-ui-vscode',
								'**/shipped/src/**',
								'**/examples/src/**',
								'**/apps/**',
								'@arbitrary-ui/node',
								'**/node/src/**'
							],
							message: 'a plugin depends on core and the viewer alone.'
						}
					]
				}
			]
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				tsconfigRootDir: import.meta.dirname,
				parser: ts.parser
			}
		}
	}
);
