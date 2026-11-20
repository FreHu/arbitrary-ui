import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { RowCommand } from './row-commands';
import { show, table } from './table-testing';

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

/** Shows the files with each path a link, and commands that note which ran on which row. */
async function showWithCommands(ran: string[]) {
	const command = (label: string, key?: string) => (path: Path) =>
		({
			label,
			key,
			run: () => ran.push(`${label} ${String(path[0])}`)
		}) satisfies RowCommand;
	await show(files, { path: { linkTemplate: '{value}' } }, undefined, {
		rowCommands: (path) =>
			[
				command('Open', 'Enter'),
				command('Beside', 'Shift+Enter'),
				command('Rename…', 'F2'),
				// Left out of the keys: the table moves with the arrows.
				command('Down', 'ArrowDown')
			].map((c) => c(path)),
		openLink: () => {
			ran.push('link');
			return { opened: true };
		}
	});
}

describe("a host's commands on a row", () => {
	it('come first in its menu, each with its key, named by the row’s path', async () => {
		const asked: Path[] = [];
		await show(files, {}, undefined, {
			rowCommands: (path) => {
				asked.push(path);
				return [
					{
						label: 'Rename…',
						key: 'F2',
						run: () => {}
					}
				];
			}
		});
		rightClick('300');
		const menu = page.getByRole('menu');
		await expect.element(menu).toBeVisible();
		expect(asked).toEqual([[1]]);
		const first = document.querySelector('[role=menu] [role=menuitem]');
		expect(first?.querySelector('.item-label')?.textContent?.trim()).toBe(
			'Rename…'
		);
		expect(first?.getAttribute('aria-keyshortcuts')).toBe('F2');
		expect(first?.querySelector('kbd')?.textContent?.trim()).toBe('F2');
	});

	it('none without the hook: the menu is the table’s own', async () => {
		await show(files);
		rightClick('300');
		await expect.element(page.getByRole('menu')).toBeVisible();
		expect(page.getByRole('menuitem', { name: 'Rename…' }).query()).toBeNull();
	});

	it('run on their key while the row has focus, never on a key the table keeps, which the console names once', async () => {
		const warns = vi.spyOn(console, 'warn').mockImplementation(() => {});
		try {
			const ran: string[] = [];
			await showWithCommands(ran);
			const link = page.getByRole('link', {
				name: 'exports/my customers.csv'
			});
			link.element().focus();
			await userEvent.keyboard('{F2}');
			await userEvent.keyboard('{ArrowDown}');
			expect(ran).toEqual(['Rename… 1']);
			const said = warns.mock.calls.filter(([m]) =>
				String(m).includes('"ArrowDown"')
			);
			expect(said).toHaveLength(1);
			expect(String(said[0][0])).toContain('"Down"');
		} finally {
			warns.mockRestore();
		}
	});

	it('on rows picked, the selection bar offers the host’s commands on them all, their keys too', async () => {
		const ran: Path[][] = [];
		// More rows than a small table shows without a toolbar, whose Select rows this is.
		const many = Array.from({ length: 6 }, (_, i) => ({
			path: `f${i}.json`,
			size: i
		}));
		await show(many, {}, undefined, {
			rowCommands: () => [],
			pickedCommands: (paths) => [
				{
					label: 'Delete…',
					key: 'Delete',
					run: () => ran.push(paths)
				}
			]
		});
		await page.getByRole('button', { name: 'Select rows' }).click();
		await userEvent.keyboard('{ArrowDown} {Shift>}{ArrowDown}{/Shift}');
		const button = page.getByRole('button', { name: 'Delete…' });
		await expect.element(button).toHaveAttribute('aria-keyshortcuts', 'Delete');
		await button.click();
		table().focus();
		await userEvent.keyboard('{Delete}');
		expect(ran).toEqual([
			[[0], [1]],
			[[0], [1]]
		]);
	});

	it('a click on the row’s link runs its Enter, a Shift-click its Shift+Enter, not the link', async () => {
		const ran: string[] = [];
		await showWithCommands(ran);
		const link = page.getByRole('link', { name: 'orders.json' });
		await link.click();
		await link.click({ modifiers: ['Shift'] });
		await userEvent.keyboard('{Enter}');
		expect(ran).toEqual(['Open 0', 'Beside 0', 'Open 0']);
	});
});
