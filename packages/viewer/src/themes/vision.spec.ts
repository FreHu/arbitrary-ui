import { describe, expect, it } from 'vitest';
import { contrast, deltaE, hex, oklab, simulate } from './vision';

describe('how a colour reads', () => {
	it('contrast follows WCAG: black on white is 21:1, #777 on white just under 4.5:1', () => {
		expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
		expect(contrast(hex('#777777'), hex('#ffffff'))).toBeCloseTo(4.48, 2);
	});
	it('OKLab puts white at lightness 1 with no hue', () => {
		const [L, a, b] = oklab([255, 255, 255]);
		expect(L).toBeCloseTo(1, 4);
		expect(Math.abs(a) + Math.abs(b)).toBeLessThan(1e-3);
	});
	it('every deficiency leaves greys alone, and brings a red and a green of one lightness together but for tritanopia', () => {
		for (const kind of ['protanopia', 'deuteranopia', 'tritanopia'] as const)
			expect(
				deltaE(simulate([128, 128, 128], kind), [128, 128, 128])
			).toBeLessThan(0.01);
		// The default look's bad and good text.
		const [red, green] = [hex('#c10007'), hex('#007a55')];
		const normal = deltaE(red, green);
		const apart = (kind: 'protanopia' | 'deuteranopia' | 'tritanopia') =>
			deltaE(simulate(red, kind), simulate(green, kind));
		expect(apart('tritanopia')).toBeGreaterThan(normal / 2);
		expect(apart('deuteranopia')).toBeLessThan(normal / 2);
		expect(apart('protanopia')).toBeLessThan(apart('tritanopia'));
	});
});
