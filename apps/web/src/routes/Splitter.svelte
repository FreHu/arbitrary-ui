<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	/**
	 * A draggable line between two panes (the WAI-ARIA window splitter): drag it, or focus it and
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
		class: className = ''
	}: {
		value: number;
		min: number;
		max: number;
		/** What a double-click puts it back to. */
		reset: number;
		/** How far an arrow key moves it. */
		step: number;
		at: (e: PointerEvent) => number;
		/** A line across the page, between panes above and below; else a line down, between columns. */
		across?: boolean;
		label: string;
		title: string;
		dragging?: boolean;
		class?: string;
	} = $props();

	const set = (v: number) => (value = Math.min(max, Math.max(min, v)));
	const [less, more] = $derived(
		across ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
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
	use:tooltip={title}
	class="group relative bg-line outline-none print:hidden {across
		? 'h-px cursor-row-resize'
		: 'w-px cursor-col-resize'} {className}"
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
		if (e.key === less) set(value - step);
		else if (e.key === more) set(value + step);
	}}
>
	<!-- A wider invisible hit area; the line itself stays 1px. -->
	<div
		class="absolute z-10 {across
			? 'inset-x-0 -top-1 -bottom-1'
			: 'inset-y-0 -right-1 -left-1'}"
	></div>
	<div
		class="absolute transition-colors group-hover:bg-accent-solid group-focus-visible:bg-accent-solid {across
			? 'inset-x-0 -top-px h-0.75'
			: 'inset-y-0 -left-px w-0.75'} {dragging ? 'bg-accent-solid' : ''}"
	></div>
</div>
