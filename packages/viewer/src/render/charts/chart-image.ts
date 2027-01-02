// Turns a chart into one image: its plot's SVG, and the words the page lays out as HTML around it (its
// title and counts, its axes, its legend, its notes), drawn together as one SVG, or a PNG of it.
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { canvasFont } from '../canvas-font';
import { copyImage, copyText } from '../clipboard';
import { inBackground } from '../in-background';
import { downloadFile } from '../download';
import { takeAlong, type MenuItem } from '../menu';
import { srgb, standaloneSvg } from './svg-file';

const NS = 'http://www.w3.org/2000/svg';
const PAD = 12;
const SWATCH = 10;
/** Sets the room between legend items in a row, and between a swatch and its words. */
const GAP = 16;
const TITLE_WEIGHT = 600;

/** Matches every chart's legend items: a swatch and its words. */
const LEGEND = '.legend-item, .entry, .key-item';
/** Matches what a chart says beside its title: how many items, how to read it, where in a tree it is. */
const ABOUT = '.chart-about';
/** Matches the words and the lines of an axis laid out around the plot. */
const AXIS_WORDS = '.axis-label';
const AXIS_LINES = '.axis-line';
/** Matches the notes under a chart, such as how many bars it leaves out. */
const NOTES = '.small-note';

/** Holds a line of words as the page shows it, and where. */
type Line = {
	words: string;
	left: number;
	right: number;
	top: number;
	bottom: number;
	look: CSSStyleDeclaration;
};

/** Reads the words in `el` line by line, broken where the page breaks them. */
function linesIn(el: Element): Line[] {
	const look = getComputedStyle(el);
	if (look.visibility === 'hidden') return [];
	const lines: Line[] = [];
	const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	while (texts.nextNode()) {
		const node = texts.currentNode as Text;
		for (const word of node.data.matchAll(/\S+/g)) {
			range.setStart(node, word.index);
			range.setEnd(node, word.index + word[0].length);
			const { left, right, top, bottom } = range.getBoundingClientRect();
			const last = lines.at(-1);
			if (last && top < (last.top + last.bottom) / 2) {
				last.words += (left - last.right > 1 ? ' ' : '') + word[0];
				last.right = right;
			} else lines.push({ words: word[0], left, right, top, bottom, look });
		}
	}
	return lines;
}

/** Says which end of a label on an axis holds still in another font: the one at the plot's edge, else its middle. */
function anchorOf(label: Line, plot: DOMRect) {
	if (Math.abs(label.left - plot.left) < 1)
		return { x: label.left, 'text-anchor': 'start' };
	if (Math.abs(label.right - plot.right) < 1)
		return { x: label.right, 'text-anchor': 'end' };
	return { x: (label.left + label.right) / 2, 'text-anchor': 'middle' };
}

/** Finds the chart's drawing: its largest SVG, not the icon in a button or the heading. */
function plotOf(figure: HTMLElement): SVGSVGElement | undefined {
	const area = (svg: SVGSVGElement) => {
		const { width, height } = svg.getBoundingClientRect();
		return width * height;
	};
	return [...figure.querySelectorAll<SVGSVGElement>('svg')]
		.filter((svg) => !svg.closest('button, .chart-title') && area(svg) > 0)
		.sort((a, b) => area(b) - area(a))[0];
}

/**
 * Builds the chart in `figure` as a standalone SVG: its title and counts above, the plot as drawn with
 * its axes where the page has them, the legend's items below in rows as wide as the plot, then the
 * notes, on the page's background, in the page's colors.
 * Returns undefined for a chart with no SVG to draw from.
 */
export function chartSvg(figure: HTMLElement): SVGSVGElement | undefined {
	const plot = plotOf(figure);
	if (!plot) return undefined;
	const style = getComputedStyle(figure);
	const size = parseFloat(style.fontSize);
	const ctx = document.createElement('canvas').getContext('2d')!;
	ctx.font = canvasFont(style);
	const width = (s: string) => ctx.measureText(s).width;

	const drawn = plot.getBoundingClientRect();
	const title = figure.querySelector('.chart-title')?.textContent?.trim() ?? '';
	const linesOf = (selector: string) =>
		[...figure.querySelectorAll(selector)].flatMap(linesIn);
	const about = linesOf(ABOUT);
	const notes = linesOf(NOTES);
	const axisWords = linesOf(`${AXIS_WORDS}:not(:has(*)), ${AXIS_WORDS} > *`);
	const axisLines = [...figure.querySelectorAll(AXIS_LINES)].map((el) => ({
		box: el.getBoundingClientRect(),
		color: getComputedStyle(el).backgroundColor
	}));
	const legend = [...figure.querySelectorAll<HTMLElement>(LEGEND)].map(
		(item) => {
			const swatch = item.querySelector('.swatch');
			const picture = item.querySelector('svg');
			return {
				color: swatch ? getComputedStyle(swatch).backgroundColor : undefined,
				picture: picture ?? undefined,
				swatch: picture?.getBoundingClientRect().width ?? SWATCH,
				label: (item.textContent ?? '').replace(/\s+/g, ' ').trim()
			};
		}
	);

	const line = size * 1.5;
	const widthOf = (l: Line) => l.right - l.left;
	ctx.font = canvasFont(style).replace(style.fontWeight, String(TITLE_WEIGHT));
	const titleWidth = width(title);
	ctx.font = canvasFont(style);
	const inner = Math.max(
		drawn.width,
		titleWidth,
		...[...about, ...notes].map(widthOf)
	);
	// The legend in rows no wider than the plot.
	const rows: { x: number; item: (typeof legend)[number] }[][] = [[]];
	let x = 0;
	for (const item of legend) {
		const w = item.swatch + 6 + width(item.label);
		if (x && x + w > inner) {
			rows.push([]);
			x = 0;
		}
		rows.at(-1)!.push({ x, item });
		x += w + GAP;
	}

	const svg = document.createElementNS(NS, 'svg');
	const beside =
		about.length === 1 && titleWidth + GAP + widthOf(about[0]) <= inner;
	const top = (title ? PAD + line : PAD) + (beside ? 0 : about.length * line);
	// The axes reach out of the plot by as much as they do on the page.
	const around = [...axisWords, ...axisLines.map((l) => l.box)];
	const plotTop =
		top + drawn.top - Math.min(drawn.top, ...around.map((b) => b.top));
	const below =
		Math.max(drawn.bottom, ...around.map((b) => b.bottom)) - drawn.bottom;
	const legendTop = plotTop + drawn.height + below + (legend.length ? PAD : 0);
	const notesTop =
		legendTop
		+ (legend.length ? rows.length * line : 0)
		+ (notes.length ? PAD / 2 : 0);
	const total = {
		width: inner + 2 * PAD,
		height: notesTop + notes.length * line + PAD
	};
	svg.setAttribute('xmlns', NS);
	svg.setAttribute('width', String(total.width));
	svg.setAttribute('height', String(total.height));
	svg.setAttribute('viewBox', `0 0 ${total.width} ${total.height}`);
	svg.setAttribute(
		'style',
		`font-family:${style.fontFamily};font-size:${style.fontSize}`
	);
	const ink = srgb(style.color);
	const add = (name: string, attrs: Record<string, string | number>) => {
		const el = document.createElementNS(NS, name);
		for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
		svg.append(el);
		return el;
	};
	/** Writes a line of words in the look the page gives it. */
	const write = (l: Line, attrs: Record<string, string | number>) => {
		add('text', {
			fill: srgb(l.look.color),
			'font-size': l.look.fontSize,
			'font-weight': l.look.fontWeight,
			...attrs
		}).textContent = l.words;
	};
	const place = (part: SVGSVGElement, x: number, y: number) => {
		const copy = standaloneSvg(part);
		copy.setAttribute('x', String(x));
		copy.setAttribute('y', String(y));
		// A line at the plot's edge is half outside it, which the page shows too.
		copy.style.overflow = getComputedStyle(part).overflow;
		svg.append(copy);
	};
	add('rect', {
		width: total.width,
		height: total.height,
		fill: srgb(style.getPropertyValue('--color-surface').trim()) || 'white'
	});
	if (title)
		add('text', {
			x: PAD,
			y: PAD + size,
			fill: ink,
			'font-weight': TITLE_WEIGHT
		}).textContent = title;
	about.forEach((l, i) =>
		write(l, {
			x: beside ? PAD + titleWidth + GAP / 2 : PAD,
			y: PAD + size + (beside ? 0 : (i + (title ? 1 : 0)) * line)
		})
	);
	for (const { box, color } of axisLines)
		add('rect', {
			x: PAD + box.left - drawn.left,
			y: plotTop + box.top - drawn.top,
			width: box.width,
			height: box.height,
			fill: srgb(color)
		});
	place(plot, PAD, plotTop);
	for (const l of axisWords) {
		const { x, ...anchor } = anchorOf(l, drawn);
		write(l, {
			x: PAD + x - drawn.left,
			y: plotTop + (l.top + l.bottom) / 2 - drawn.top,
			'dominant-baseline': 'central',
			...anchor
		});
	}
	rows.forEach((row, r) => {
		const y = legendTop + r * line;
		for (const { x: at, item } of row) {
			if (item.picture)
				place(
					item.picture,
					PAD + at,
					y + (line - item.picture.getBoundingClientRect().height) / 2
				);
			else if (item.color)
				add('rect', {
					x: PAD + at,
					y: y + (line - SWATCH) / 2,
					width: SWATCH,
					height: SWATCH,
					rx: 2,
					fill: srgb(item.color)
				});
			add('text', {
				x: PAD + at + item.swatch + 6,
				y: y + line / 2,
				fill: ink,
				'dominant-baseline': 'central'
			}).textContent = item.label;
		}
	});
	notes.forEach((l, i) =>
		write(l, {
			x: PAD,
			y: notesTop + (i + 0.5) * line,
			'dominant-baseline': 'central'
		})
	);
	return svg;
}

/** Draws an SVG as a PNG, twice its size so it stays sharp on a dense screen. */
export async function svgPng(svg: SVGSVGElement): Promise<Blob> {
	const width = Number(svg.getAttribute('width'));
	const height = Number(svg.getAttribute('height'));
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
		new XMLSerializer().serializeToString(svg)
	)}`;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = width * 2;
	canvas.height = height * 2;
	const g = canvas.getContext('2d')!;
	g.scale(2, 2);
	g.drawImage(image, 0, 0, width, height);
	return canvasPng(canvas);
}

/** Turns what a canvas shows into a PNG. */
export const canvasPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
	new Promise((done, fail) =>
		canvas.toBlob(
			(b) => (b ? done(b) : fail(new Error('No image'))),
			'image/png'
		)
	);

/** Builds the menu line that copies or downloads `png()` as `<file>.png`; a failure is said `near`. */
export const pngItem = (
	png: () => Promise<Blob>,
	file: string,
	near: HTMLElement | undefined
): MenuItem => {
	const save = () =>
		inBackground(
			png().then((b) => downloadFile(`${file}.png`, b, 'image/png')),
			near
		);
	return takeAlong(
		t('chart.image'),
		() => {
			copyImage(png(), near, save);
		},
		save
	);
};

/**
 * Builds the menu lines that take a chart along as an image, PNG and SVG; none for a chart drawn without
 * an SVG. `name` names the downloaded files.
 */
export function imageItems(
	figure: HTMLElement | undefined,
	name: string
): MenuItem[] {
	if (!figure || !plotOf(figure)) return [];
	const svg = () => chartSvg(figure)!;
	const file = name || 'chart';
	return [
		pngItem(() => svgPng(svg()), file, figure),
		takeAlong(
			'SVG',
			() => {
				copyText(new XMLSerializer().serializeToString(svg()), figure);
			},
			() =>
				downloadFile(
					`${file}.svg`,
					new XMLSerializer().serializeToString(svg()),
					'image/svg+xml'
				)
		)
	];
}
