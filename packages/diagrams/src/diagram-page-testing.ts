// Helpers the diagrams' browser specs share: a block to show, a drawn diagram to find and look at.
import { expect } from 'vitest';
import { page } from 'vitest/browser';
import { closeMenu } from '@arbitrary-ui/viewer/render/table-testing';
import { t } from './i18n/index';

/** Writes `code` as a ```mermaid block in markdown. */
export const fence = (code: string) => `\`\`\`mermaid\n${code}\n\`\`\`\n`;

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

/** Right-clicks a drawn diagram, picks "Show the code", and waits for the code under it. */
export async function showCodeOf(drawn: Element) {
	drawn.dispatchEvent(
		new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
	);
	await page
		.getByRole('menuitemcheckbox', { name: t('diagrams.showCode') })
		.click();
	const pre = drawn.closest('figure')!.querySelector('pre')!;
	await expect.poll(() => pre.checkVisibility()).toBe(true);
	await closeMenu();
}
