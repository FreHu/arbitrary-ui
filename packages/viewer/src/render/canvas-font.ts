/**
 * Writes `style`'s font as a canvas takes it, to measure text drawn in it: style, weight, size and
 * family. Not the computed `font` shorthand, which Chrome leaves empty when a longhand it can't
 * write (tabular digits, say) is set: the canvas then measures in its own 10px sans-serif.
 */
export const canvasFont = (style: CSSStyleDeclaration) =>
	`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
