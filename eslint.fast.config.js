// The repo's ESLint config without the rules that need types (`npm run lint:fast`).
// Those rules make typescript-eslint build a TypeScript program over the repo: about 4x the time and
// most of the CPU. `npm run lint` runs everything; this runs the rest while several agents work.
import config from './eslint.config.js';

const plugins = Object.assign({}, ...config.map((c) => c.plugins ?? {}));

/** Finds whether a rule needs type information, by its plugin's `requiresTypeChecking`. */
function needsTypes(id) {
	const slash = id.indexOf('/');
	if (slash < 0) return false;
	const rule = plugins[id.slice(0, slash)]?.rules?.[id.slice(slash + 1)];
	return rule?.meta?.docs?.requiresTypeChecking === true;
}

/** Drops what makes the parser build a TypeScript program, keeping the rest of its options. */
function withoutProgram(languageOptions) {
	const options = languageOptions?.parserOptions;
	if (!options?.projectService) return languageOptions;
	const parserOptions = { ...options };
	delete parserOptions.projectService;
	delete parserOptions.tsconfigRootDir;
	return { ...languageOptions, parserOptions };
}

export default [
	...config.map((c) => ({
		...c,
		...(c.languageOptions && {
			languageOptions: withoutProgram(c.languageOptions)
		}),
		...(c.rules && {
			rules: Object.fromEntries(
				Object.entries(c.rules).filter(([id]) => !needsTypes(id))
			)
		})
	})),
	// A comment that turns off a rule left out here is used in the full run.
	{ linterOptions: { reportUnusedDisableDirectives: 'off' } }
];
