import { describe, expect, it } from 'vitest';
import { markdownHtml } from '../markdown';

const html = (md: string) =>
	markdownHtml(md, { calloutTitle: (kind) => `«${kind}»` }).replaceAll(
		'\n',
		''
	);

describe('callouts', () => {
	it('reads GitHub’s alerts, the title in the reader’s words', () => {
		expect(html('> [!WARNING]\n> Zone C is almost full.')).toBe(
			'<div class="au-callout" data-callout="warning"><p class="au-callout-title">«warning»</p><p>Zone C is almost full.</p></div>'
		);
		expect(html('> [!caution]\n> Can’t be undone.')).toContain(
			'data-callout="caution"'
		);
	});

	it('takes the author’s title, and folds behind `-` or `+`, open with `+`', () => {
		expect(html('> [!warning]- Ladder *needed*\n> Zone C’s top shelves.')).toBe(
			'<details class="au-callout" data-callout="warning"><summary class="au-callout-title">Ladder <em>needed</em></summary><p>Zone C’s top shelves.</p></details>'
		);
		expect(html('> [!tip]+ Open\n> Body')).toContain(
			'<details class="au-callout" data-callout="tip" open><summary'
		);
	});

	it('draws an alias as its kind, and a type of the author’s own as a note titled by it', () => {
		expect(html('> [!faq]\n> Who signs off?')).toContain(
			'data-callout="question"><p class="au-callout-title">«question»</p>'
		);
		expect(html('> [!recipe] Pancakes\n> Flour.')).toContain(
			'data-callout="note"><p class="au-callout-title">Pancakes</p>'
		);
		expect(html('> [!recipe]\n> Flour.')).toContain(
			'<p class="au-callout-title">Recipe</p>'
		);
	});

	it('reads one inside another, a title alone, and leaves other quotes as quotes', () => {
		expect(
			html('> [!example]\n> > [!note] Inner\n> > Nested.\n>\n> After.')
		).toBe(
			'<div class="au-callout" data-callout="example"><p class="au-callout-title">«example»</p>'
				+ '<div class="au-callout" data-callout="note"><p class="au-callout-title">Inner</p><p>Nested.</p></div>'
				+ '<p>After.</p></div>'
		);
		expect(html('> [!info] Counting starts at 6:00')).toBe(
			'<div class="au-callout" data-callout="info"><p class="au-callout-title">Counting starts at 6:00</p></div>'
		);
		expect(html('> A quote.\n>\n> > [not] a callout')).toBe(
			'<blockquote><p>A quote.</p><blockquote><p>[not] a callout</p></blockquote></blockquote>'
		);
	});

	it('keeps the text’s own markup out of its title', () => {
		expect(html('> [!note] <img src=x onerror=alert(1)>')).toContain(
			'<p class="au-callout-title">&lt;img src=x onerror=alert(1)&gt;</p>'
		);
	});
});
