import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import Splitter from './Splitter.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

describe('a splitter', () => {
	it('arrow keys move it within its bounds, a double-click puts it back, a drag sets it', async () => {
		const props = $state({
			value: 40,
			min: 15,
			max: 85,
			reset: 40,
			step: 2,
			across: true,
			at: (e: PointerEvent) => e.clientY / 10,
			label: 'Resize',
			title: 'Drag'
		});
		await render(Splitter, props);
		const sep = page.getByRole('separator', { name: 'Resize' });
		await expect.element(sep).toHaveAttribute('aria-orientation', 'horizontal');

		sep.element().focus();
		await userEvent.keyboard('{ArrowDown}{ArrowDown}');
		await expect.element(sep).toHaveAttribute('aria-valuenow', '44');
		for (let i = 0; i < 40; i++) await userEvent.keyboard('{ArrowUp}');
		await expect.element(sep).toHaveAttribute('aria-valuenow', '15');

		await userEvent.dblClick(sep);
		await expect.element(sep).toHaveAttribute('aria-valuenow', '40');

		const el = sep.element();
		el.dispatchEvent(
			new PointerEvent('pointerdown', { pointerId: 1, bubbles: true })
		);
		el.dispatchEvent(
			new PointerEvent('pointermove', {
				pointerId: 1,
				clientY: 600,
				bubbles: true
			})
		);
		await expect.element(sep).toHaveAttribute('aria-valuenow', '60');
		expect(props.value).toBe(60);
	});

	it('the arrows across its line dock the second pane at that side, and leave its size', async () => {
		const docked: string[] = [];
		for (const across of [true, false]) {
			const { unmount } = await render(Splitter, {
				value: 50,
				min: 15,
				max: 85,
				reset: 50,
				step: 2,
				across,
				at: () => 50,
				label: 'Resize',
				title: 'Drag',
				ondock: (side: 'before' | 'after') => docked.push(`${across}:${side}`)
			});
			const sep = page.getByRole('separator', { name: 'Resize' });
			sep.element().focus();
			// A line across the page docks by Left and Right; one down it, by Up and Down.
			await userEvent.keyboard(
				across ? '{ArrowLeft}{ArrowRight}' : '{ArrowUp}{ArrowDown}'
			);
			await expect.element(sep).toHaveAttribute('aria-valuenow', '50');
			await unmount();
		}
		expect(docked).toEqual([
			'true:before',
			'true:after',
			'false:before',
			'false:after'
		]);
	});
});
