import { describe, expect, it } from 'vitest';
import { ariaCount, ariaGlimpse, parseAriaSnapshot } from './aria';

// Holds what Playwright 1.64's `locator.ariaSnapshot()` wrote for a page with a form, a list, a table.
const SNAPSHOT = `- banner:
  - navigation "Main":
    - link "Home":
      - /url: /
    - 'link "Docs: \\"quoted\\" name"':
      - /url: /docs?x=1&y=2
- main:
  - heading "Orders" [level=1]
  - paragraph:
    - text: Showing
    - strong: "20"
    - text: of 120 orders.
  - textbox "Customer":
    - /placeholder: Name or email
    - text: Ann
  - checkbox "Express only" [checked]
  - button "Apply" [disabled]
  - list:
    - listitem: "Second: with colon"
- contentinfo: © 2026`;

// Holds the same page in its AI mode: every node a ref to act on.
const WITH_REFS = `- generic [active] [ref=e1]:
  - main [ref=e6]:
    - heading "Orders" [level=1] [ref=e7]
    - 'link "Docs: \\"quoted\\" name" [ref=e5] [cursor=pointer]':
      - /url: /docs?x=1&y=2
    - textbox "Notes" [ref=e42]: line one line two`;

describe('parseAriaSnapshot', () => {
	it('reads roles, names, attributes, text and properties', () => {
		const nodes = parseAriaSnapshot(SNAPSHOT)!;
		expect(nodes.map((n) => n.role)).toEqual(['banner', 'main', 'contentinfo']);
		const [nav] = nodes[0].children;
		expect(nav).toMatchObject({ role: 'navigation', name: 'Main' });
		expect(nav.children[1]).toMatchObject({
			role: 'link',
			name: 'Docs: "quoted" name',
			props: { url: '/docs?x=1&y=2' },
			children: []
		});
		const main = nodes[1].children;
		expect(main[0]).toMatchObject({ name: 'Orders', attrs: [['level', '1']] });
		expect(main[1].children.map((c) => [c.role, c.text])).toEqual([
			['text', 'Showing'],
			['strong', '20'],
			['text', 'of 120 orders.']
		]);
		expect(main[2]).toMatchObject({
			props: { placeholder: 'Name or email' },
			children: [{ role: 'text', text: 'Ann' }]
		});
		expect(main[3].attrs).toEqual([['checked']]);
		expect(nodes[2]).toMatchObject({ role: 'contentinfo', text: '© 2026' });
		expect(ariaCount(nodes)).toBe(17);
	});

	it('a name with an escape JSON refuses reads as written', () => {
		const nodes = parseAriaSnapshot('- button "Save \\q"\n- link "Home"')!;
		expect(nodes.map((n) => n.name)).toEqual(['Save \\q', 'Home']);
	});

	it('reads the AI mode’s refs as attributes', () => {
		const [root] = parseAriaSnapshot(WITH_REFS)!;
		expect(root.attrs).toEqual([['active'], ['ref', 'e1']]);
		const [heading, link, notes] = root.children[0].children;
		expect(heading.attrs).toEqual([
			['level', '1'],
			['ref', 'e7']
		]);
		expect(link).toMatchObject({ name: 'Docs: "quoted" name' });
		expect(notes).toMatchObject({ text: 'line one line two' });
	});

	it('glimpses a snapshot by its headings, else its first names', () => {
		expect(ariaGlimpse(parseAriaSnapshot(SNAPSHOT)!)).toBe('Orders');
		expect(
			ariaGlimpse(
				parseAriaSnapshot('- list:\n  - listitem: One\n  - link "Two"')!
			)
		).toBe('One · Two');
	});

	it('other YAML lists and text are not snapshots', () => {
		expect(
			parseAriaSnapshot('- name: web\n  port: 80\n- name: api')
		).toBeUndefined();
		expect(parseAriaSnapshot('- buy milk\n- call mum')).toBeUndefined();
		expect(parseAriaSnapshot('- heading "One line" [level=1]')).toBeUndefined();
		expect(
			parseAriaSnapshot('Just a sentence\nover two lines')
		).toBeUndefined();
	});
});
