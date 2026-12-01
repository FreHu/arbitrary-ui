import { describe, expect, it } from 'vitest';
import { markdownHtml, parseMarkdown } from '../markdown';
import { markdownLayout } from '../markdown';

const html = (md: string) =>
	markdownHtml(md, { calloutTitle: (kind) => `«${kind}»` }).replaceAll(
		'\n',
		''
	);

describe('fenced callouts (:::)', () => {
	it('read VitePress’s and Docusaurus’s, their title after a space or in brackets', () => {
		expect(html('::: tip\nScan the shelf label first.\n:::')).toBe(
			'<div class="au-callout" data-callout="tip"><p class="au-callout-title">«tip»</p><p>Scan the shelf label first.</p></div>'
		);
		expect(html('::: warning Ladder *needed*\nZone C.\n:::')).toContain(
			'<p class="au-callout-title">Ladder <em>needed</em></p><p>Zone C.</p>'
		);
		expect(html(':::note[Counting]\nAt 6:00.\n:::')).toContain(
			'data-callout="note"><p class="au-callout-title">Counting</p>'
		);
	});

	it('hold markdown: lists, code, a fence of fewer colons inside a longer one', () => {
		expect(
			html('::::warning\n- one\n- two\n\n```\n:::\n```\n:::\n::::\nAfter.')
		).toBe(
			'<div class="au-callout" data-callout="warning"><p class="au-callout-title">«warning»</p>'
				+ '<ul><li>one</li><li>two</li></ul><div class="code-box"><div class="code-frame"><pre class="code-block"><code>:::</code></pre></div></div><p>:::</p></div>'
				+ '<p>After.</p>'
		);
	});

	it('fold as VitePress’s details, and leave colons that open nothing as text', () => {
		expect(html('::: details Opening hours\nMon–Fri.\n:::')).toContain(
			'<details class="au-callout" data-callout="note"><summary class="au-callout-title">Opening hours</summary><p>Mon–Fri.</p></details>'
		);
		expect(html('Time: 12:30\n\n:: not one')).toBe(
			'<p>Time: 12:30</p><p>:: not one</p>'
		);
	});

	it('run to the end of the file when never closed', () => {
		expect(html('::: info\nStill inside.')).toBe(
			'<div class="au-callout" data-callout="info"><p class="au-callout-title">«info»</p><p>Still inside.</p></div>'
		);
	});
});

describe('indented callouts (!!!, ???)', () => {
	it('read MkDocs’s: the quoted title, the indented lines under it, blank lines between', () => {
		expect(
			html('!!! warning "Almost full"\n    Zone C.\n\n    Over 95 %.\n\nAfter.')
		).toBe(
			'<div class="au-callout" data-callout="warning"><p class="au-callout-title">Almost full</p><p>Zone C.</p><p>Over 95 %.</p></div><p>After.</p>'
		);
		expect(html('!!! note\n    The count runs monthly.')).toContain(
			'<p class="au-callout-title">«note»</p><p>The count runs monthly.</p>'
		);
	});

	it('fold with ???, open with ???+', () => {
		expect(html('??? tip "Folded"\n    Left to right.')).toContain(
			'<details class="au-callout" data-callout="tip"><summary class="au-callout-title">Folded</summary>'
		);
		expect(html('???+ info\n    Open.')).toContain(
			'<details class="au-callout" data-callout="info" open>'
		);
	});

	it('end at the first line that isn’t indented, and leave lines MkDocs wouldn’t read as text', () => {
		expect(html('!!! bug\n    Inside.\nOutside.')).toBe(
			'<div class="au-callout" data-callout="bug"><p class="au-callout-title">«bug»</p><p>Inside.</p></div><p>Outside.</p>'
		);
		expect(html('!!! Wow!!!\n\n!!! Big news, everyone\n\n!!!no')).toBe(
			'<p>!!! Wow!!!</p><p>!!! Big news, everyone</p><p>!!!no</p>'
		);
		// Classes after the type are read and shown nowhere.
		expect(html('!!! note inline end\n    Beside.')).toContain(
			'<p class="au-callout-title">«note»</p><p>Beside.</p>'
		);
	});
});

describe('callouts in a markdown file', () => {
	it('are one element each for Alt+click', () => {
		const text =
			'# Notes\n\n::: tip\nOne.\n\nTwo.\n:::\n\n!!! note\n    Three.\n\nEnd.\n';
		const parts = markdownLayout(text).blocks[0].parts!;
		expect(parts.map((p) => text.slice(p.start, p.end))).toEqual([
			'# Notes',
			'::: tip\nOne.\n\nTwo.\n:::',
			'!!! note\n    Three.',
			'End.'
		]);
		expect(parseMarkdown(text).blocks).toHaveLength(1);
	});
});
