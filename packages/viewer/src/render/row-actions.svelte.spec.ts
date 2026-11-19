import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import { show } from './table-testing';

const files = [
	{ path: 'orders.json', size: 120 },
	{ path: 'exports/my customers.csv', size: 300 }
];

/** Right-clicks the cell showing `text`, as a mouse does. */
function rightClick(text: string) {
	const td = [...document.querySelectorAll<HTMLElement>('.au-table td')].find(
		(c) => c.textContent?.trim() === text
	)!;
	const r = td.getBoundingClientRect();
	td.dispatchEvent(
		new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: r.left + 5,
			clientY: r.top + 5
		})
	);
}

describe("a host's actions on a row", () => {
	it('come first in its menu, named by the row’s path', async () => {
		const asked: Path[] = [];
		await show(files, {}, undefined, {
			rowActions: (path) => {
				asked.push(path);
				return [{ label: 'Rename…', onclick: () => {} }];
			}
		});
		rightClick('300');
		const menu = page.getByRole('menu');
		await expect.element(menu).toBeVisible();
		expect(asked).toEqual([[1]]);
		const first = document.querySelector('[role=menu] [role=menuitem]');
		expect(first?.textContent?.trim()).toBe('Rename…');
	});

	it('none without the hook: the menu is the table’s own', async () => {
		await show(files);
		rightClick('300');
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(page.getByRole('menuitem', { name: 'Rename…' }).query()).toBeNull();
	});
});

describe('a path link template', () => {
	it('opens the file through the host, as written', async () => {
		const asked: string[] = [];
		await show(files, { path: { linkTemplate: '{value}' } }, undefined, {
			openLink: (href) => {
				asked.push(href);
				return { opened: true };
			}
		});
		await page.getByRole('link', { name: 'exports/my customers.csv' }).click();
		expect(asked).toEqual(['exports/my%20customers.csv']);
	});
});
