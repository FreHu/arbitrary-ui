/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	endOfLine: 'lf',
	trailingComma: 'none',
	printWidth: 80,
	experimentalOperatorPosition: 'start',
	singleAttributePerLine: true,
	bracketSameLine: false,
	// Lets tags break as `<b>\n\ttext\n</b>` instead of `<b>text</b\n>`. It can add or drop a space
	// between inline elements: `node scripts/check-render-unchanged.ts` shows where.
	htmlWhitespaceSensitivity: 'ignore',
	plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss'],
	overrides: [{ files: '*.svelte', options: { parser: 'svelte' } }],
	tailwindStylesheet: './packages/viewer/src/render/layout.css'
};

export default config;
