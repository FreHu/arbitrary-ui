// Turns a chart into one image: its title, its plot and its legend, which the page lays out as HTML
// around the plot's SVG, drawn together as one SVG, or a PNG of it.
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

/** Matches every chart's legend items: a swatch and its words. */
const LEGEND = '.legend-item, .entry';

/** Finds the chart's drawing: its largest SVG, not a button's icon. */
function plotOf(figure: HTMLElement): SVGSVGElement | undefined {
	const area = (svg: SVGSVGElement) => {
		const { width, height } = svg.getBoundingClientRect();
		return width * height;
	};
	return [...figure.querySelectorAll<SVGSVGElement>('svg')]
		.filter((svg) => !svg.closest('button') && area(svg) > 0)
		.sort((a, b) => area(b) - area(a))[0];
}

/**
 * Builds the chart in `figure` as a standalone SVG: its title above, the plot as drawn, the legend's
 * items below in rows as wide as the plot, on the page's background, in the page's colors.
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
	const legend = [...figure.querySelectorAll<HTMLElement>(LEGEND)].map(
		(item) => ({
			color: item.querySelector('.swatch')
				? getComputedStyle(item.querySelector('.swatch')!).backgroundColor
				: undefined,
			label: (item.textContent ?? '').replace(/\s+/g, ' ').trim()
		})
	);

	// The legend in rows no wider than the plot.
	const line = size * 1.5;
	const inner = Math.max(drawn.width, width(title));
	const rows: { x: number; item: (typeof legend)[number] }[][] = [[]];
	let x = 0;
	for (const item of legend) {
		const w = SWATCH + 6 + width(item.label);
		if (x && x + w > inner) {
			rows.push([]);
			x = 0;
		}
		rows.at(-1)!.push({ x, item });
		x += w + GAP;
	}

	const svg = document.createElementNS(NS, 'svg');
	const top = title ? PAD + line : PAD;
	const legendTop = top + drawn.height + (legend.length ? PAD : 0);
	const total = {
		width: inner + 2 * PAD,
		height: legendTop + (legend.length ? rows.length * line : 0) + PAD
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
			'font-weight': 600
		}).textContent = title;
	const copy = standaloneSvg(plot);
	copy.setAttribute('x', String(PAD));
	copy.setAttribute('y', String(top));
	svg.append(copy);
	rows.forEach((row, r) => {
		const y = legendTop + r * line;
		for (const { x: at, item } of row) {
			if (item.color)
				add('rect', {
					x: PAD + at,
					y: y + (line - SWATCH) / 2,
					width: SWATCH,
					height: SWATCH,
					rx: 2,
					fill: srgb(item.color)
				});
			add('text', {
				x: PAD + at + SWATCH + 6,
				y: y + line / 2,
				fill: ink,
				'dominant-baseline': 'central'
			}).textContent = item.label;
		}
	});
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
