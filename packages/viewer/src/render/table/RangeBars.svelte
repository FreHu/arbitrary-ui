<script lang="ts">
	import type { ValueDistribution } from '@arbitrary-ui/core/infer/value-distribution';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '../tooltip.svelte.ts';

	type Bins = Extract<ValueDistribution, { kind: 'bins' }>;

	/**
	 * Draws how a column's numbers or dates spread, as the value distribution under its heading does but taller,
	 * and lets a drag across the bars pick a span: the filter's fields fill in from it. A click picks
	 * one bar. Pointer only: the fields beside it take the same span from the keyboard.
	 */
	let {
		bins,
		picked,
		label,
		onpick
	}: {
		bins: Bins;
		/** Holds the span the filter keeps, in the bins' units: either end may be open. */
		picked: { lo?: number; hi?: number } | undefined;
		/** Writes bar `i`'s span and count, for its tooltip. */
		label: (i: number) => string;
		/** Hands over the first and last bar picked. */
		onpick: (first: number, last: number) => void;
	} = $props();

	const peak = $derived(Math.max(1, ...bins.counts));
	let drag = $state<{ from: number; to: number }>();

	/** Tells whether bar `i` falls in the span being dragged, else in the filter's. */
	function inSpan(i: number): boolean {
		if (drag)
			return (
				i >= Math.min(drag.from, drag.to) && i <= Math.max(drag.from, drag.to)
			);
		if (!picked || (picked.lo === undefined && picked.hi === undefined))
			return false;
		const lo = bins.edges[i];
		const hi = bins.edges[i + 1];
		return (
			(picked.hi === undefined || lo <= picked.hi)
			&& (picked.lo === undefined || hi > picked.lo)
		);
	}

	/** Finds the bar under the pointer, held to the ends once it leaves them. */
	function barAt(e: PointerEvent, box: HTMLElement): number {
		const r = box.getBoundingClientRect();
		const share = (e.clientX - r.left) / r.width;
		return Math.max(
			0,
			Math.min(bins.counts.length - 1, Math.floor(share * bins.counts.length))
		);
	}
</script>

<!-- Pointer only: the From and To fields below take the same span from the keyboard. -->
<div
	class="range-bars"
	aria-hidden="true"
	{@attach tooltip(() => t('filter.dragBars'))}
	onpointerdown={(e) => {
		const at = barAt(e, e.currentTarget);
		e.currentTarget.setPointerCapture(e.pointerId);
		drag = { from: at, to: at };
	}}
	onpointermove={(e) => {
		if (drag) drag = { ...drag, to: barAt(e, e.currentTarget) };
	}}
	onpointerup={() => {
		if (!drag) return;
		const { from, to } = drag;
		drag = undefined;
		onpick(Math.min(from, to), Math.max(from, to));
	}}
	onpointercancel={() => (drag = undefined)}
>
	{#each bins.counts as n, i (i)}
		<span
			class={['bar', { in: inSpan(i) }]}
			{@attach tooltip(() => (n ? label(i) : undefined))}
		>
			<span
				class="fill"
				style:height="{(n / peak) * 100}%"
			></span>
		</span>
	{/each}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.range-bars {
			display: flex;
			gap: 1px;
			align-items: flex-end;
			height: 3rem;
			cursor: col-resize;
			touch-action: none;
			user-select: none;
		}
		.bar {
			display: flex;
			flex: 1 1 0;
			align-items: flex-end;
			height: 100%;
		}
		.fill {
			width: 100%;
			min-height: 1px;
			background-color: color-mix(in srgb, var(--cat-1) 30%, transparent);
		}
		.in .fill {
			background-color: var(--cat-1);
		}
	}
</style>
