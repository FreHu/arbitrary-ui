/**
 * Limits how many levels below itself an "Expand all" opens. Nobody reads anything deeper, and a
 * file nested a thousand levels deep opens fine only because it opens collapsed: expanding all of it
 * would freeze the page. Collapsing has no limit.
 */
export const EXPAND_LEVELS = 32;
