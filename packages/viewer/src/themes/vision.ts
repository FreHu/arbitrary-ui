// Measures how a colour reads: its WCAG contrast against another, and how it looks to a reader with one of
// the common colour-vision deficiencies. For the theme specs; colours are sRGB, 0–255.
import { clamp01 } from '../render/clamp';

export type Rgb = [number, number, number];
export type Deficiency = 'protanopia' | 'deuteranopia' | 'tritanopia';

const linear = (v: number) => {
	v /= 255;
	return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const encoded = (v: number) => {
	const c = clamp01(v);
	return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
};

/** Turns `#rrggbb` into sRGB. */
export function hex(h: string): Rgb {
	const n = parseInt(h.replace('#', ''), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Computes WCAG 2.2 relative luminance. */
export function luminance(c: Rgb): number {
	const [r, g, b] = c.map(linear);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Computes the WCAG 2.2 contrast ratio, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
	const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

/**
 * Holds Machado, Oliveira & Fernandes (2009), "A physiologically-based model for simulation of color
 * vision deficiency", severity 1.0: the full dichromacy. Applied to linear RGB.
 */
const MACHADO: Record<Deficiency, number[][]> = {
	protanopia: [
		[0.152286, 1.052583, -0.204868],
		[0.114503, 0.786281, 0.099216],
		[-0.003882, -0.048116, 1.051998]
	],
	deuteranopia: [
		[0.367322, 0.860646, -0.227968],
		[0.280085, 0.672501, 0.047413],
		[-0.01182, 0.04294, 0.968881]
	],
	tritanopia: [
		[1.255528, -0.076749, -0.178779],
		[-0.078411, 0.930809, 0.147602],
		[0.004733, 0.691367, 0.3039]
	]
};

/** Returns the colour as a reader with `kind` sees it. */
export function simulate(c: Rgb, kind: Deficiency): Rgb {
	const l = c.map(linear);
	return MACHADO[kind].map((row) =>
		encoded(row[0] * l[0] + row[1] * l[1] + row[2] * l[2])
	) as Rgb;
}

/** Converts to Björn Ottosson's OKLab (2020): L 0–1, a and b around 0. */
export function oklab(c: Rgb): [number, number, number] {
	const [r, g, b] = c.map(linear);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	];
}

/** Computes the Euclidean distance in OKLab (CSS Color 4's deltaEOK); about 0.02 is a just-noticeable difference. */
export function deltaE(a: Rgb, b: Rgb): number {
	const [p, q] = [oklab(a), oklab(b)];
	return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Composites `top` with opacity `alpha` over `under`. */
export function over(top: Rgb, alpha: number, under: Rgb): Rgb {
	return top.map((v, i) => v * alpha + under[i] * (1 - alpha)) as Rgb;
}
