// The math example draws every formula it shows, chemistry and physics among them: the plugin's
// own specs can't read the examples.
import './install';
import { describe, expect, it } from 'vitest';
import {
	renderOnce,
	showMarkdown
} from '@arbitrary-ui/viewer/render/table-testing';
import mathExample from '@arbitrary-ui/examples/markdown/math.md?raw';

describe('the math example', () => {
	renderOnce(() => showMarkdown(mathExample));

	it('draws every formula, chemistry and physics among them', async () => {
		await expect
			.poll(() => document.querySelectorAll('.au-markdown math').length)
			.toBeGreaterThan(10);
		expect(document.querySelectorAll('.au-markdown .unreadable')).toHaveLength(
			0
		);
		const tex = [
			...document.querySelectorAll('.au-markdown math annotation')
		].map((a) => a.textContent);
		expect(tex.some((t) => t?.includes('\\ce{'))).toBe(true);
		expect(tex.some((t) => t?.includes('\\ket{'))).toBe(true);
	});
});
