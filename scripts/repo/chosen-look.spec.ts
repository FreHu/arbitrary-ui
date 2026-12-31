// The chosen one of several buttons looks the same everywhere, and every theme reaches it: its
// colors are --control-on-border, --control-on-background and --control-on-color (tokens.css).
// Buttons joined into one take the whole look from .button-group (controls.css). A rule that
// colors a pressed, checked or `.on` element with anything else is a second look: it reads the
// three, or is listed here with why it differs.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, type AST } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';

/** Lists, by file and selector, what is colored by hand because it is not a chosen button. */
const OWN_LOOK: Record<string, string> = {
	"packages/viewer/src/render/controls.css | .icon-button[aria-pressed='true']":
		'a frameless switch, kept tinted',
	"packages/viewer/src/render/controls.css | .code-tool[aria-pressed='true']":
		'a switch over a code block, on its own ground',
	"packages/viewer/src/render/find/FindBox.svelte | .flag[aria-pressed='true']":
		'a switch inside the search field',
	"apps/web/src/routes/app/PanelRail.svelte | .toggle[aria-pressed='true']":
		'the open panel in the rail',
	"apps/web/src/routes/app/PanelRail.svelte | .toggle[aria-pressed='true']::before":
		"that panel's bar on the rail's edge",
	'packages/viewer/src/render/EditToggle.svelte | .edit-values.on':
		'editing is filled, to be the only filled one',
	"packages/viewer/src/render/table/TableToolbar.svelte | .differences[aria-pressed='true']":
		'in the color of a difference',
	'packages/viewer/src/render/SidePanel.svelte | .detail.on':
		"a column's small mark that it shows below",
	"packages/viewer/src/render/table/ColumnSettings.svelte | .choice-line[aria-pressed='true']":
		'a line of a list, marked by a tick',
	'packages/viewer/src/render/charts/PieChart.svelte | .entry.on':
		"the legend's line under the pointer",
	'packages/music/src/render/SoundPicture.svelte | .kind.on':
		"over a sound's moving picture, which ignores the theme"
};

const STATE = /\[aria-(pressed|checked)=(['"])true\2\]|\.on(?![\w-])/;
const COLORS =
	/^(background(-color)?|color|border(-[a-z-]+)?-color|border(-top|-right|-bottom|-left)?)$/;

/** Lists `file | selector` for every rule that colors a chosen element with colors of its own. */
function ownLooks(file: string, text: string): string[] {
	const css = file.endsWith('.svelte')
		? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
				.map((m) => m[1])
				.join('\n')
		: text;
	const sheet = parse(`<style>${css}</style>`, { modern: true }).css!;
	const found: string[] = [];
	const walk = (
		nodes: (AST.CSS.Rule | AST.CSS.Atrule | AST.CSS.Declaration)[],
		above: string
	) => {
		const own = nodes.filter((n) => n.type === 'Declaration');
		if (
			STATE.test(above.replace(/:not\([^)]*\)/g, ''))
			&& own.some(
				(d) =>
					COLORS.test(d.property) && !d.value.startsWith('var(--control-on-')
			)
		)
			found.push(`${file} | ${above}`);
		for (const n of nodes) {
			if (n.type === 'Declaration' || !n.block) continue;
			const selector =
				n.type === 'Rule'
					? `${above} ${css_(n.prelude)}`.trim().replace(/ &/g, '')
					: above;
			walk(n.block.children, selector);
		}
	};
	/** Gives a selector as written, on one line. */
	const css_ = (s: AST.CSS.SelectorList) =>
		`<style>${css}</style>`.slice(s.start, s.end).replace(/\s+/g, ' ');
	walk(sheet.children, '');
	return found;
}

describe('the chosen one of several buttons', () => {
	it('is found colored by hand, nested or not, and not where it reads the three', () => {
		expect(
			ownLooks(
				'x.css',
				".a { &[aria-pressed='true'] { color: red } } .b.on { background-color: blue }"
			)
		).toEqual(["x.css | .a[aria-pressed='true']", 'x.css | .b.on']);
		expect(
			ownLooks(
				'x.css',
				".a[aria-checked='true'] { color: var(--control-on-color) } .a:not([aria-pressed='true']):hover { color: red } .only { color: red }"
			)
		).toEqual([]);
	});

	it('has no look of its own in a component or a stylesheet', () => {
		const files = globSync('{packages,apps}/*/src/**/*.{svelte,css}', {
			cwd: repoRoot,
			exclude: (f) => /[\\/](node_modules|themes)[\\/]/.test(f)
		});
		const found = files.flatMap((f) =>
			ownLooks(
				f.replaceAll('\\', '/'),
				readFileSync(path.join(repoRoot, f), 'utf8')
			)
		);
		expect(found.filter((f) => !(f in OWN_LOOK))).toEqual([]);
		// An entry whose rule is gone would excuse the next one of that name.
		expect(Object.keys(OWN_LOOK).filter((f) => !found.includes(f))).toEqual([]);
	});
});
