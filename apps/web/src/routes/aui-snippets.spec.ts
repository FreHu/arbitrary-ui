// The aui files the site's pages show are the first a visitor sees, and may copy: each reads without a complaint.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { parseAui } from '@arbitrary-ui/core/infer/aui';
import AuiDiff from './AuiDiff.svelte';

const PAGES = import.meta.glob<string>(['./**/*.svelte', '!./app/**'], {
	query: '?raw',
	import: 'default',
	eager: true
});

/** Reads the two sides of the comparison as the page shows them. */
const sides = render(AuiDiff)
	.body.split('aria-label=')
	.slice(1)
	.map((side) =>
		[...side.matchAll(/<code[^>]*>(.*?)<\/code>/g)]
			.map(([, line]) => line.replace(/<[^>]*>/g, '').replaceAll('&quot;', '"'))
			.join('\n')
	);

describe('an aui file on the site', () => {
	it.each(sides.map((text, i) => [['before', 'after'][i], text]))(
		'reads without a complaint: %s the change',
		(_, text) => {
			expect(text).toContain('"chart"');
			expect(parseAui(text).errors).toEqual([]);
		}
	);

	it('is on no other page, which would need a check here', () => {
		const holding = Object.entries(PAGES)
			.filter(([, source]) => /"\$(?:\[\]\.\w+)?":/.test(source))
			.map(([path]) => path);
		expect(holding).toEqual(['./AuiDiff.svelte']);
	});
});
