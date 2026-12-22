import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { mathCore } from './core';
import Formula from './Formula.svelte';

/** Formulas in markdown drawn as MathML: `$…$` in a line, `$$…$$` and math blocks displayed. */
export const math: ViewerPlugin = {
	...mathCore,
	fences: { math: Formula, 'math-display': Formula },
	inlineCode: {
		math: Formula,
		'math-display': Formula,
		'math-ticks': Formula
	}
};
