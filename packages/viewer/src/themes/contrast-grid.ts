// Describes which colors can sit on which in the preview, by role, so that contrast is checked as
// a grid (every text role on every background) rather than as pairs someone thought of. A
// background is a plain role, or a translucent layer (a row's wash, the hovered cell, a color
// scale's strongest shade) composited over what it lies on. themes/accessible.svelte.spec.ts
// resolves the roles in each theme and checks the grid.

/** Lists the roles text is drawn in, anywhere a background below shows: 4.5:1. */
export const TEXT_ROLES = [
	'ink',
	'ink-soft',
	'muted',
	'accent',
	'key',
	'code',
	'good',
	'bad',
	'warn',
	'info',
	'added',
	'removed',
	'syntax-string',
	'syntax-number',
	'syntax-boolean',
	'syntax-keyword',
	'syntax-function',
	'syntax-type',
	'syntax-variable',
	'syntax-arrow'
];

/** Lists the marks that carry meaning (an icon, a flag, a focus ring, a row's change bar): 3:1. */
export const MARK_ROLES = ['faint', 'accent-solid', 'bad-solid', 'changed'];

/** Lists the backgrounds that are a role of their own. A translucent one lies on the surface. */
export const PLAIN_BACKGROUNDS = [
	'canvas',
	'surface',
	'subtle',
	'tint',
	'accent-soft',
	'code-background',
	'code-in-field'
];

/** Lists the backgrounds a row's wash lies on: a table's rows, plain and striped. */
export const UNDER_WASH = ['surface', 'subtle'];

/**
 * Names each wash a table cell can carry, by the classes that set it (hooks.css), so a theme's
 * own wash (Color-blind safe's for a difference) is the one checked.
 */
export const WASHES: { name: string; row: string; cell: string }[] = [
	{ name: 'difference', row: '', cell: 'au-diff' },
	{ name: 'passed difference', row: '', cell: 'au-passed' },
	{ name: 'expected difference', row: '', cell: 'au-expected' },
	{ name: 'open row', row: 'au-open', cell: '' },
	{ name: 'selected row', row: 'au-selected', cell: '' },
	{
		name: 'selected row and column',
		row: 'au-selected',
		cell: 'au-picked-column'
	}
];

/** Gives the hovered cell's layer, over any wash (tokens.css, hooks.css). */
export const HOVER = 'var(--cell-hover)';

/**
 * Lists the pairs where a role sits on one background only: a filled button's text, a
 * status's ink on its own tint.
 */
export const OWN_PAIRS: [fg: string, bg: string][] = [
	['on-accent', 'accent-solid'],
	['good-ink', 'good-tint'],
	['bad-ink', 'bad-tint'],
	['bad-ink', 'bad-soft'],
	['warn-ink', 'warn-tint'],
	['warn-ink', 'warn-soft'],
	['info-ink', 'info-tint'],
	['changed-ink', 'changed-tint'],
	['changed-ink', 'changed-soft'],
	['control-on-color', 'control-on-background']
];

/**
 * Lists pairs the grid makes that never meet in the preview, each with where that is held, so
 * an exception is a decision someone can check rather than a gap.
 */
export const NEVER: { fg: string; bg: RegExp; why: string }[] = [];

/** Tells whether the grid skips `fg` on the background named `bg`. */
export const never = (fg: string, bg: string) =>
	NEVER.some((n) => n.fg === fg && n.bg.test(bg));
