// Turns a drawn chart into an SVG file of its own: the page's stylesheet doesn't go along, so each
// element carries the colors, lines and font the page gave it.

/** Lists what the page's styles set on a chart's parts, which are written onto each part. */
const PROPERTIES = [
	'fill',
	'stroke',
	'stroke-width',
	'stroke-dasharray',
	'stroke-linecap',
	'stroke-linejoin',
	'font-family',
	'font-size',
	'font-weight',
	'text-anchor',
	'dominant-baseline',
	'display',
	'visibility',
	'opacity',
	'fill-opacity'
];

/** Lists the properties holding a color, written as plain sRGB (see `srgb`). */
const COLORS = new Set(['fill', 'stroke']);

let pixel: CanvasRenderingContext2D | null | undefined;

/**
 * Turns a CSS color into `rgb()` or `rgba()`, by painting it: the page's colors are mixed in
 * OKLab (tokens.css), which many programs that open an SVG file can't read. Leaves `none`, a
 * `url(…)` and anything unpaintable as it is.
 */
export function srgb(color: string): string {
	if (!color || color === 'none' || color.startsWith('url(')) return color;
	pixel ??= document
		.createElement('canvas')
		.getContext('2d', { willReadFrequently: true });
	if (!pixel) return color;
	pixel.canvas.width = pixel.canvas.height = 1;
	pixel.clearRect(0, 0, 1, 1);
	pixel.fillStyle = color;
	pixel.fillRect(0, 0, 1, 1);
	const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
	return a === 255
		? `rgb(${r}, ${g}, ${b})`
		: `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`;
}

/** Turns `svg` into a file: its own namespace, its look written in, as shown on the page now. */
export const svgFile = (svg: SVGSVGElement): string =>
	new XMLSerializer().serializeToString(standaloneSvg(svg));

/**
 * Copies `svg` so it looks as it does on the page without the page's stylesheet, sized as it's
 * drawn there: to stand on its own or inside another drawing.
 */
export function standaloneSvg(svg: SVGSVGElement): SVGSVGElement {
	const copy = svg.cloneNode(true) as SVGSVGElement;
	const from = [svg, ...svg.querySelectorAll('*')];
	const to = [copy, ...copy.querySelectorAll('*')];
	from.forEach((el, i) => {
		const style = getComputedStyle(el);
		const target = to[i] as SVGElement;
		target.removeAttribute('class');
		target.setAttribute(
			'style',
			PROPERTIES.map((p) => {
				const value = style.getPropertyValue(p);
				return `${p}:${COLORS.has(p) ? srgb(value) : value}`;
			}).join(';')
		);
	});
	copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	copy.removeAttribute('role');
	// Sized by CSS on the page, which doesn't go along: its laid-out size, in its own attributes. Not
	// its box on screen, which a zoomed diagram's pane scales.
	const style = getComputedStyle(svg);
	const width = parseFloat(style.width);
	const height = parseFloat(style.height);
	if (width && height) {
		copy.setAttribute('width', String(width));
		copy.setAttribute('height', String(height));
	}
	return copy;
}
