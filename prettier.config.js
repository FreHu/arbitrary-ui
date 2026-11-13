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
	plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss'],
	overrides: [{ files: '*.svelte', options: { parser: 'svelte' } }],
	tailwindStylesheet: './packages/viewer/src/render/layout.css'
};

export default config;
