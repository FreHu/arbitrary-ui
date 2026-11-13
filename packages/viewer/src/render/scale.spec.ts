import { describe, expect, it } from 'vitest';
import { scaleFill, scaleLayer } from './scale';

describe('colour scales', () => {
	it('shade follows the value’s place between min and max', () => {
		expect(scaleFill('shade', 50, 0.25, { min: 25, max: 125 })).toEqual({
			tone: 'pos',
			share: 0.25,
			bar: false
		});
	});

	it('a bar is measured from zero when nothing is negative', () => {
		// The smallest value still gets a bar: 25 of 125, not 0.
		expect(scaleFill('bar', 25, 0, { min: 25, max: 125 }).share).toBe(0.2);
		expect(scaleFill('bar', 125, 1, { min: 25, max: 125 }).share).toBe(1);
	});

	it('a bar over negative values falls back to the place between min and max', () => {
		expect(scaleFill('bar', -10, 0.4, { min: -50, max: 50 }).share).toBe(0.4);
		expect(scaleFill('bar', 0, 0.5, { min: 0, max: 0 }).share).toBe(0.5);
	});

	it('diverge is red below zero, blue above, by distance from zero', () => {
		const range = { min: -50, max: 100 };
		expect(scaleFill('diverge', -25, 0, range)).toEqual({
			tone: 'neg',
			share: 0.25,
			bar: false
		});
		expect(scaleFill('diverge', 100, 1, range)).toEqual({
			tone: 'pos',
			share: 1,
			bar: false
		});
		expect(scaleFill('diverge', 0, 0.5, range).share).toBe(0);
	});

	it('diverge over all zeros has no colour rather than dividing by zero', () => {
		expect(scaleFill('diverge', 0, 0.5, { min: 0, max: 0 }).share).toBe(0);
	});

	it('as CSS: a bar stops at its share, a wash uses the tone’s variable', () => {
		expect(
			scaleLayer({
				tone: 'pos',
				share: 0.2,
				bar: true
			})
		).toContain('20.0%, transparent 0');
		expect(
			scaleLayer({
				tone: 'neg',
				share: 0.5,
				bar: false
			})
		).toContain('var(--scale-neg) 27.5%');
	});
});
