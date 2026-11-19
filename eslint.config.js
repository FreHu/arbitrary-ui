import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';
import noPromiseHandler from './scripts/eslint/no-promise-handler.js';

/** Lists what core may not import: nothing above it. */
const aboveCore = [
	{
		group: [
			'@arbitrary-ui/viewer',
			'@arbitrary-ui/viewer/*',
			'@arbitrary-ui/music',
			'@arbitrary-ui/music/*',
			'@arbitrary-ui/pictures',
			'@arbitrary-ui/pictures/*',
			'@arbitrary-ui/video',
			'@arbitrary-ui/video/*',
			'@arbitrary-ui/math',
			'@arbitrary-ui/math/*',
			'@arbitrary-ui/diagrams',
			'@arbitrary-ui/diagrams/*',
			'@arbitrary-ui/shipped',
			'@arbitrary-ui/shipped/*',
			'**/music/src/**',
			'**/pictures/src/**',
			'**/video/src/**',
			'**/math/src/**',
			'**/diagrams/src/**',
			'**/shipped/src/**',
			'@arbitrary-ui/examples',
			'@arbitrary-ui/examples/*',
			'@arbitrary-ui/web',
			'@arbitrary-ui/chrome',
			'@arbitrary-ui/element',
			'arbitrary-ui-vscode',
			'arbitrary-ui-vscode/*',
			'**/viewer/src/**',
			'**/examples/src/**',
			'**/apps/**'
		],
		message: 'core depends on nothing above it.'
	}
];

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	// Working files, ignored by the global git ignore rather than this repo's.
	{ ignores: ['.scratch/', 'scripts/screenshots/lib/'] },
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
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
			'prefer-object-spread': 'error',
			'logical-assignment-operators': 'error',
			'no-unused-expressions': 'error',
			'default-case-last': 'error',
			'max-depth': ['error', 4]
		}
	},
	{
		// An object of three properties or more is written a property per line, as hints files are.
		// This rule breaks the line after its `{`; Prettier, which keeps an object broken there, then
		// puts each property on a line of its own. Fewer than three stay as written.
		plugins: { '@stylistic': stylistic },
		rules: {
			'@stylistic/object-curly-newline': [
				'error',
				{
					ObjectExpression: {
						minProperties: 3,
						multiline: true,
						consistent: true
					}
				}
			],
			// A blank line between a class's methods; one-line members (fields, $state) may sit together.
			'@stylistic/lines-between-class-members': [
				'error',
				'always',
				{ exceptAfterSingleLine: true }
			]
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
							name: ['copyText', 'copyImage']
						}
					]
				}
			],
			'@typescript-eslint/no-misused-promises': 'error'
		}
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
		plugins: { local: { rules: { 'no-promise-handler': noPromiseHandler } } },
		rules: { 'local/no-promise-handler': 'error' }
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
								'@arbitrary-ui/music/*',
								'@arbitrary-ui/pictures',
								'@arbitrary-ui/pictures/*',
								'@arbitrary-ui/video',
								'@arbitrary-ui/video/*',
								'@arbitrary-ui/math',
								'@arbitrary-ui/math/*',
								'@arbitrary-ui/diagrams',
								'@arbitrary-ui/diagrams/*',
								'@arbitrary-ui/shipped',
								'@arbitrary-ui/shipped/*',
								'**/music/src/**',
								'**/pictures/src/**',
								'**/video/src/**',
								'**/math/src/**',
								'**/diagrams/src/**',
								'**/shipped/src/**',
								'@arbitrary-ui/examples',
								'@arbitrary-ui/examples/*',
								'@arbitrary-ui/web',
								'@arbitrary-ui/chrome',
								'@arbitrary-ui/element',
								'arbitrary-ui-vscode',
								'arbitrary-ui-vscode/*',
								'**/examples/src/**',
								'**/apps/**'
							],
							message: 'viewer depends on core alone (examples only in specs).'
						}
					]
				}
			]
		}
	},
	{
		// Single-file builds (the exported page, the VS Code webview, the CLI, the tag) can't split
		// code: the plugins' examples would ride along inlined. Only the web app's library lists them.
		files: [
			'apps/web/src/export/**',
			'apps/vscode/src/**',
			'apps/cli/src/**',
			'apps/element/src/**'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: '@arbitrary-ui/shipped/examples',
							message: 'a single-file build would carry every example inlined.'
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
			'packages/pictures/src/**',
			'packages/video/src/**',
			'packages/math/src/**',
			'packages/diagrams/src/**'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [
								'@arbitrary-ui/shipped',
								'@arbitrary-ui/shipped/*',
								'@arbitrary-ui/examples',
								'@arbitrary-ui/examples/*',
								'@arbitrary-ui/web',
								'@arbitrary-ui/chrome',
								'@arbitrary-ui/element',
								'arbitrary-ui-vscode',
								'arbitrary-ui-vscode/*',
								'**/shipped/src/**',
								'**/examples/src/**',
								'**/apps/**'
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
