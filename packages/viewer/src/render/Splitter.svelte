<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { plainKey } from './typing';
	/**
	 * Draws a draggable line between two panes (the WAI-ARIA window splitter): drag it, or focus it and
	 * use the arrow keys; double-click puts it back. `at` turns the pointer into a value, in
	 * whatever unit the caller keeps (a percentage, pixels).
	 */
	let {
		value = $bindable(),
		min,
		max,
		reset,
		step,
		at,
		across,
		label,
		title,
		dragging = $bindable(false),
		class: className = '',
		ondock
	}: {
		value: number;
		min: number;
		max: number;
		/** Sets what a double-click puts it back to. */
		reset: number;
		/** Sets how far an arrow key moves it. */
		step: number;
		at: (e: PointerEvent) => number;
		/** Draws a line across the page, between panes above and below; else a line down, between columns. */
		across?: boolean;
		label: string;
		title: string;
		dragging?: boolean;
		class?: string;
		/**
		 * Moves the second pane to a side, from the arrow keys across the line (Left and Right on a
		 * line across the page, Up and Down on one down it): `before` to the left or top, `after` to
		 * the right or bottom. Unset, those keys do nothing.
		 */
		ondock?: (side: 'before' | 'after') => void;
	} = $props();

	const set = (v: number) => (value = Math.min(max, Math.max(min, v)));
	const [less, more] = $derived(
		across ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
	);
	const [dockBefore, dockAfter] = $derived(
		across ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
	);
</script>

<!-- A focusable separator is the WAI-ARIA window splitter pattern; Svelte's check doesn't know it. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	role="separator"
	aria-orientation={across ? 'horizontal' : 'vertical'}
	aria-label={label}
	aria-valuenow={Math.round(value)}
	aria-valuemin={min}
	aria-valuemax={max}
	tabindex="0"
	{@attach tooltip(() => title)}
	class={[`splitter screen-only ${className}`, { across }]}
	onpointerdown={(e) => {
		e.currentTarget.setPointerCapture(e.pointerId);
		dragging = true;
	}}
	onpointermove={(e) => {
		if (dragging) set(at(e));
	}}
	onpointerup={() => (dragging = false)}
	onlostpointercapture={() => (dragging = false)}
	ondblclick={() => (value = reset)}
	onkeydown={(e) => {
		if (!plainKey(e)) return;
		if (e.key === less) set(value - step);
		else if (e.key === more) set(value + step);
		else if (ondock && e.key === dockBefore) ondock('before');
		else if (ondock && e.key === dockAfter) ondock('after');
		else return;
		e.preventDefault();
	}}
>
	<!-- A wider invisible hit area; the line itself stays 1px. -->
	<div class="hit"></div>
	<div class={['line', { dragging }]}></div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.splitter {
			position: relative;
			width: 1px;
			background-color: var(--color-line);
			outline-style: none;
			cursor: col-resize;
			&.across {
				width: auto;
				height: 1px;
				cursor: row-resize;
			}
		}
		.hit {
			position: absolute;
			z-index: 10;
			inset: 0 -0.25rem;
			.across > & {
				inset: -0.25rem 0;
			}
		}
		.line {
			position: absolute;
			inset-block: 0;
			left: -1px;
			width: 0.1875rem;
			transition: background-color 150ms cubic-bezier(0.4, 0, 0.2, 1);
			.across > & {
				inset-block: auto;
				inset-inline: 0;
				top: -1px;
				width: auto;
				height: 0.1875rem;
			}
			.splitter:focus-visible > &,
			&.dragging {
				background-color: var(--color-accent-solid);
			}
			@media (hover: hover) {
				.splitter:hover > & {
					background-color: var(--color-accent-solid);
				}
			}
		}
	}
</style>
