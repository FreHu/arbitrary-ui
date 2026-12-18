// Helpers the diagrams' browser specs share: a page of blocks to show, a drawn diagram to find and look at.
import { expect } from 'vitest';
import { page, type Locator } from 'vitest/browser';
import {
	closeMenu,
	renderOnce,
	showMarkdown,
	withPlugin
} from '@arbitrary-ui/viewer/render/table-testing';
import { svgFile } from '@arbitrary-ui/viewer/render/charts/svg-file';
import { t } from './i18n/index';
import type { MessageArgs } from './i18n/message-args';
import { diagrams } from './viewer';

/** Writes `code` as a ```mermaid block in markdown. */
const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

/**
 * Installs the diagrams plugin and shows each of `codes` as a ```mermaid block of one markdown
 * page, rendered once for the `describe` that calls this.
 */
export function showMermaid(...codes: string[]) {
	withPlugin(diagrams);
	renderOnce(() => showMarkdown(codes.map(fence).join('\n')));
}

/** Holds the keys of the diagrams' names that count their parts (`diagrams.gantt`). */
type CountedName = {
	[K in keyof MessageArgs]: MessageArgs[K] extends {
		count: number;
		n: string | number;
	}
		? K
		: never;
}[keyof MessageArgs];

/** Gives the name screen readers know a diagram of `n` parts by, its kind's message `key`. */
export const diagramName = (key: CountedName, n: number) =>
	t(key, { count: n, n: String(n) });

/** Waits for the diagram screen readers know as `name` to be drawn, and returns its SVG. */
export async function drawnDiagram(name: string): Promise<SVGSVGElement> {
	const chart = page.getByRole('img', { name });
	await expect.element(chart).toBeVisible();
	return chart.element() as SVGSVGElement;
}

/** Lists the pairs of `elements` (their text) whose boxes on the page overlap: none in a laid-out diagram. */
export function overlapping(elements: Element[]): [string, string][] {
	const boxes = elements.map((e) => e.getBoundingClientRect());
	const name = (i: number) => elements[i].textContent?.trim() ?? '';
	const out: [string, string][] = [];
	for (const [i, a] of boxes.entries())
		for (const [k, b] of boxes.entries())
			if (
				k > i
				&& a.right > b.left
				&& b.right > a.left
				&& a.bottom > b.top
				&& b.bottom > a.top
			)
				out.push([name(i), name(k)]);
	return out;
}

/** Finds the code of the block that `drawn` (a diagram or chart in it) was drawn from. */
export const codeOf = (drawn: Element) =>
	drawn.closest('figure.au-fence')!.querySelector('pre')!;

/**
 * Right-clicks a drawn diagram, lets `look` check its menu, picks "Show the code", and waits for
 * the code under it.
 */
export async function showCodeOf(
	drawn: Element,
	look: (menu: Locator) => void | Promise<void> = () => {}
) {
	drawn.dispatchEvent(
		new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
	);
	const menu = page.getByRole('menu').first();
	await expect.element(menu).toBeVisible();
	await look(menu);
	await page
		.getByRole('menuitemcheckbox', { name: t('diagrams.showCode') })
		.click();
	const pre = codeOf(drawn);
	await expect.poll(() => pre.checkVisibility()).toBe(true);
	await closeMenu();
}

/** Expects the code under a drawn diagram hidden, then shows it from the menu as `showCodeOf` does. */
export async function showHiddenCodeOf(
	drawn: Element,
	look?: (menu: Locator) => void | Promise<void>
) {
	expect(codeOf(drawn).checkVisibility()).toBe(false);
	await showCodeOf(drawn, look);
}

/** Writes `svg` as a file, as saving the image does, and expects it to stand alone as SVG. */
export function svgFileOf(svg: SVGSVGElement) {
	const file = svgFile(svg);
	expect(file).toContain('xmlns="http://www.w3.org/2000/svg"');
	return file;
}

/** Waits for the block whose code matches `text` to show, and expects it left as code, not drawn. */
export async function expectLeftAsCode(text: RegExp) {
	const code = page.getByText(text);
	await expect.element(code).toBeVisible();
	expect(code.element().closest('figure')!.hasAttribute('data-drawn')).toBe(
		false
	);
}
