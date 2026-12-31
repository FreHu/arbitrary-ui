// A strip with words and the buttons that answer them is laid out one way: the `banner-row` class
// (blocks.css). A banner that holds buttons of another kind is listed here with why.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, type AST } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';

const OWN_LAYOUT: Record<string, string> = {
	'packages/viewer/src/render/PlacesStrip.svelte':
		'its places run on in the line, each a button',
	'packages/viewer/src/document/ProblemLines.svelte':
		'its button opens the rest of its lines'
};

/** Tells whether `source` has an element of the `banner` class, not `banner-row`, with a button in it. */
function laysOutItsOwn(source: string) {
	let found = false;
	const walk = (node: unknown, inBanner: boolean) => {
		if (!node || typeof node !== 'object') return;
		const el = node as AST.RegularElement;
		if (el.type === 'RegularElement') {
			const cls = el.attributes.find(
				(a) => a.type === 'Attribute' && a.name === 'class'
			) as AST.Attribute | undefined;
			const names = cls ? source.slice(cls.start, cls.end) : '';
			if (/\bbanner\b(?!-)/.test(names)) inBanner = !/banner-row/.test(names);
			if (inBanner && el.name === 'button') found = true;
		}
		for (const child of Object.values(node))
			if (typeof child === 'object') walk(child, inBanner);
	};
	walk(parse(source, { modern: true }).fragment, false);
	return found;
}

const own = globSync('{packages,apps}/*/src/**/*.svelte', { cwd: repoRoot })
	.map((f) => f.replaceAll('\\', '/'))
	.filter((f) => laysOutItsOwn(readFileSync(path.join(repoRoot, f), 'utf8')));

describe('a banner with buttons', () => {
	it('is told apart from a banner row', () => {
		const button = '<div><button>Go</button></div>';
		expect(laysOutItsOwn(`<div class="banner note">${button}</div>`)).toBe(
			true
		);
		expect(
			laysOutItsOwn(`<div class="banner note banner-row">${button}</div>`)
		).toBe(false);
	});

	it('is a banner row', () => {
		expect(own.filter((f) => !(f in OWN_LAYOUT))).toEqual([]);
	});

	it('is not excused in a file that no longer has its own', () => {
		expect(Object.keys(OWN_LAYOUT).filter((f) => !own.includes(f))).toEqual([]);
	});
});
