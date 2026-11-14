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
	plugins: ['prettier-plugin-svelte'],
	overrides: [{ files: '*.svelte', options: { parser: 'svelte' } }]
};

export default config;
