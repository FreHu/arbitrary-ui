// A cell's badge naming what its text is ("HTML · 8.2 KB") ends the text: after the last word, or at the
// end of the second line where the text is cut, whole and in sight.
import { describe, expect, it } from 'vitest';
import { bodyRows, show, table } from '../table-testing';

const html = (items: number) =>
	`<!DOCTYPE html>\n<html>\n<body>\n${'<p class="note">Bring the parcel to the desk.</p>\n'.repeat(items)}</body>\n</html>`;
const aria = Array.from(
	{ length: 30 },
	(_, i) => `- heading "Section number ${i}" [level=2]`
).join('\n');
const KINDS = {
	html: { short: html(1), long: html(80) },
	sql: {
		short:
			'SELECT id, city, total FROM orders WHERE total > 100 AND paid = 1 ORDER BY total DESC, city',
		long: `SELECT ${Array.from({ length: 80 }, (_, i) => `column_${i}`).join(', ')} FROM orders WHERE id = 1`
	},
	aria: { short: aria.split('\n').slice(0, 6).join('\n'), long: aria }
};

/** Shows the kind's two texts in a column `width` px wide, and finds the text's box in each row. */
async function cells(kind: keyof typeof KINDS, width: number) {
	const { short, long } = KINDS[kind];
	await show(
		[
			{ id: 1, body: short },
			{ id: 2, body: long }
		],
		{ body: { width } }
	);
	await expect
		.poll(() => table().querySelectorAll('.glimpse').length, { timeout: 2000 })
		.toBe(2);
	// The badge is placed once the layout is measured, before the next frame shows.
	await new Promise((r) =>
		requestAnimationFrame(() => requestAnimationFrame(r))
	);
	return bodyRows().map((row) => {
		const text = row.querySelector<HTMLElement>('.glimpse')!;
		const words = document.createRange();
		words.selectNodeContents(text.querySelector('.words')!);
		return {
			row: row.getBoundingClientRect(),
			text,
			box: text.getBoundingClientRect(),
			lines: [...words.getClientRects()],
			badge: text.querySelector('.badge')!.getBoundingClientRect()
		};
	});
}

describe('the badge of a text in a cell', () => {
	it('ends the line of a snapshot short enough to open in its cell', async () => {
		const short = '- heading "One" [level=1]\n- button "Go"';
		await show(
			[
				{ id: 1, body: short },
				{ id: 2, body: short.replace('One', 'One long name') }
			],
			{ body: { width: 170 } }
		);
		for (const row of bodyRows()) {
			const [text, badge] = row.querySelector('.opener')!.children;
			expect(badge.matches('.badge')).toBe(true);
			const cell = row.querySelector('.au-td[data-key="body"]')!;
			expect(badge.getBoundingClientRect().left).toBeGreaterThan(
				text.getBoundingClientRect().right
			);
			expect(badge.getBoundingClientRect().right).toBeLessThanOrEqual(
				cell.getBoundingClientRect().right
			);
		}
	});

	it.each(
		(['html', 'sql', 'aria'] as const).flatMap((kind) =>
			[1000, 260, 150, 125].map((width) => [kind, width] as const)
		)
	)('ends it, whole and in sight: %s, %d px', async (kind, width) => {
		const found = await cells(kind, width);
		// Two lines of the text and the cell's padding: the badge adds nothing.
		for (const { row } of found) expect(row.height).toBeLessThanOrEqual(42);
		for (const { text, box, lines, badge } of found) {
			// The text starts where the cell's text does, the badge after it.
			expect(Math.abs(lines[0].left - box.left)).toBeLessThan(1);
			expect(text.lastElementChild?.matches('.badge')).toBe(true);
			expect(badge.left).toBeGreaterThanOrEqual(box.left - 0.5);
			expect(badge.right).toBeLessThanOrEqual(box.right + 0.5);
			expect(badge.top).toBeGreaterThanOrEqual(box.top - 0.5);
			expect(badge.bottom).toBeLessThanOrEqual(box.bottom + 0.5);
			// No line in sight runs under it. Clamped to one line, the words' own box hides the rest.
			const own = text.querySelector('.words')!;
			const end = Math.min(
				box.bottom,
				getComputedStyle(own).overflow === 'hidden'
					? own.getBoundingClientRect().bottom
					: box.bottom
			);
			for (const l of lines)
				if (l.top < end - 4 && l.bottom > badge.top + 4)
					expect(l.right).toBeLessThanOrEqual(badge.left + 0.5);
		}
		const [short, long] = found;
		if (width === 1000) {
			const last = short.lines.at(-1)!;
			expect(short.badge.left - last.right).toBeLessThan(12);
			expect(short.text.dataset.clipped).toBeUndefined();
		}
		if (width < 1000) {
			expect(long.text.dataset.clipped).toBe(width > 200 ? 'beside' : 'under');
			// On the second line.
			expect(long.badge.top).toBeGreaterThan(long.box.top + 12);
		}
	});
});
