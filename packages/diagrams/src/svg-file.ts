// A drawn chart as an SVG file of its own: the page's stylesheet doesn't go along, so each
// element carries the colours, lines and font the page gave it.

/** What the page's styles set on a chart's parts, written onto each part. */
const PROPERTIES = [
	'fill',
	'stroke',
	'stroke-width',
	'stroke-dasharray',
	'font-family',
	'font-size',
	'font-weight',
	'text-anchor',
	'dominant-baseline',
	'display'
];

/** `svg` as a file: its own namespace, its look written in, as the page shows it now. */
export function svgFile(svg: SVGSVGElement): string {
	const copy = svg.cloneNode(true) as SVGSVGElement;
	const from = [svg, ...svg.querySelectorAll('*')];
	const to = [copy, ...copy.querySelectorAll('*')];
	from.forEach((el, i) => {
		const style = getComputedStyle(el);
		const target = to[i] as SVGElement;
		target.removeAttribute('class');
		target.setAttribute(
			'style',
			PROPERTIES.map((p) => `${p}:${style.getPropertyValue(p)}`).join(';')
		);
	});
	copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	copy.removeAttribute('role');
	return new XMLSerializer().serializeToString(copy);
}
