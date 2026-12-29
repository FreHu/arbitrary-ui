import { describe, expect, it } from 'vitest';
import {
	placeBeside,
	popupPlace,
	widestBeside,
	type Spot
} from './popup-place';

/** Shows 1000 × 640 of the window, from its top left corner. */
const room = { left: 0, top: 0, width: 1000, height: 640 };
const list = { width: 200, height: 250 };
/** Draws a field 40px tall whose top is at `top`. */
const field = (top: number, left = 100) => ({
	left,
	top,
	right: left + 300,
	bottom: top + 40
});

describe('a list beside its field', () => {
	it.each([
		['goes below where it fits', field(100), { side: 'below', top: 142 }],
		['goes above near the foot', field(560), { side: 'above', top: 308 }],
		[
			'goes below and scrolls where neither side fits but below is larger',
			field(200),
			{ side: 'below', top: 242, maxHeight: undefined }
		]
	])('%s', (_, at, want) => {
		expect(popupPlace(list, at, room, { gap: 2 })).toMatchObject(want);
	});

	it('takes the larger side and scrolls inside it where neither fits', () => {
		const low = { ...room, height: 300 };
		expect(popupPlace(list, field(160), low, { gap: 2 })).toMatchObject({
			side: 'above',
			maxHeight: 150,
			top: 8
		});
		expect(popupPlace(list, field(80), low, { gap: 2 })).toMatchObject({
			side: 'below',
			maxHeight: 170,
			top: 122
		});
	});

	it('keeps its side while the reader types, however long the list grows', () => {
		const at = field(400);
		const short = { width: 200, height: 100 };
		expect(popupPlace(short, at, room, { gap: 2 }).side).toBe('below');
		expect(popupPlace(list, at, room, { gap: 2, side: 'below' })).toMatchObject(
			{ side: 'below', maxHeight: 190, top: 442 }
		);
	});

	it.each<[string, number, Spot['side'], Spot['side']]>([
		['stays where it still fits', 300, 'above', 'above'],
		['stays below where that is still the larger side', 250, 'below', 'below'],
		[
			'goes over where it no longer fits and has more room there',
			500,
			'below',
			'above'
		],
		['goes back below once above runs out', 60, 'above', 'below']
	])('%s after a scroll', (_, top, side, want) => {
		expect(
			popupPlace(list, field(top), room, { gap: 2, side, moved: true }).side
		).toBe(want);
	});

	it('lines up with the field’s start or end, kept inside what shows', () => {
		const at = field(100, 900);
		expect(popupPlace(list, at, room, {}).left).toBe(792);
		expect(popupPlace(list, field(100), room, { align: 'end' }).left).toBe(200);
		expect(
			popupPlace(list, field(100, -100), room, { align: 'end' }).left
		).toBe(8);
	});

	it('goes by what shows: above a phone’s keyboard, in a zoomed page’s part', () => {
		const seen = { left: 50, top: 100, width: 390, height: 400 };
		expect(popupPlace(list, field(420, 60), seen, { gap: 2 })).toMatchObject({
			side: 'above',
			top: 168,
			left: 60
		});
	});
});

describe('a menu at the point it opened', () => {
	const at = (x: number, y: number) => ({
		left: x,
		right: x,
		top: y,
		bottom: y
	});
	const menu = { width: 200, height: 250 };

	it.each([
		['opens from the point', at(100, 100), { left: 100, top: 100 }],
		['flips left at the edge', at(950, 100), { left: 750, top: 100 }],
		['slides up at the foot', at(100, 600), { left: 100, top: 382 }],
		['keeps off the edges', at(2, 2), { left: 8, top: 2 }]
	])('%s', (_, point, want) => {
		expect(popupPlace(menu, point, room, { over: true })).toMatchObject(want);
	});

	it('scrolls where it is taller than what shows', () => {
		expect(
			popupPlace({ width: 200, height: 900 }, at(100, 300), room, {
				over: true
			})
		).toMatchObject({ top: 8, maxHeight: 624 });
	});

	it('centers under a point', () => {
		expect(
			popupPlace(menu, at(500, 100), room, { over: true, align: 'center' }).left
		).toBe(400);
	});
});

describe('a popup beside what opened it', () => {
	/** Draws a rail 24px wide and as tall as the window, its left side at `left`. */
	const rail = (left: number) => ({
		left,
		top: 40,
		right: left + 24,
		bottom: 640
	});

	it.each([
		['before a rail at the window’s end', rail(960), 760],
		['after one at its start', rail(10), 34]
	])('goes %s, touching it', (_, at, left) => {
		expect(placeBeside(list, at, room, 300)).toEqual({
			left,
			top: 175,
			maxHeight: undefined
		});
	});

	it('starts at the anchor’s top without a height to be at', () => {
		expect(placeBeside(list, rail(960), room).top).toBe(40);
	});

	it.each([
		[30, 8],
		[630, 382]
	])('stays in the window at %i', (middle, top) => {
		expect(placeBeside(list, rail(960), room, middle).top).toBe(top);
	});

	it('scrolls where it is taller than the window', () => {
		const tall = { width: 200, height: 900 };
		expect(placeBeside(tall, rail(960), room, 300)).toMatchObject({
			top: 8,
			maxHeight: 624
		});
	});

	it('is as wide as the roomier side at most', () => {
		expect(widestBeside(rail(960), room)).toBe(952);
		expect(widestBeside(rail(10), room)).toBe(958);
	});
});
