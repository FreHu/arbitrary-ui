<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { extent } from '@arbitrary-ui/core/infer/guards';
	import './palette.css';

	let {
		values,
		format,
		last = true
	}: {
		values: number[];
		format: (n: number) => string;
		/** Shows the latest value beside the line, as a table cell reads it. */
		last?: boolean;
	} = $props();

	const W = 80;
	const H = 20;
	const { min: lo, max: hi } = $derived(extent(values) ?? { min: 0, max: 0 });
	const at = (v: number, i: number) => {
		const x = (i / (values.length - 1)) * (W - 4) + 2;
		const y = hi === lo ? H / 2 : H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
		return [x, y] as const;
	};
	const points = $derived(values.map((v, i) => at(v, i).join(',')).join(' '));
	const end = $derived(at(values.at(-1)!, values.length - 1));
	/** Sets how many values show on hover: every value, up to a screenful. */
	const SHOWN = 60;
	const listed = $derived(
		values.slice(0, SHOWN).map(format).join(', ')
			+ (values.length > SHOWN
				? `, ${t('value.moreItems', {
						n: values.length - SHOWN,
						count: values.length - SHOWN
					})}`
				: '')
	);
</script>

<span
	class="au-sparkline sparkline"
	use:tooltip={listed}
>
	<svg
		width={W}
		height={H}
		role="img"
		aria-label={t('value.sparkline', {
			count: values.length,
			first: format(values[0]),
			last: format(values.at(-1)!),
			min: format(lo),
			max: format(hi)
		})}
	>
		<polyline
			{points}
			fill="none"
			stroke="var(--cat-1)"
			stroke-width="1.5"
			stroke-linejoin="round"
			stroke-linecap="round"
		/>
		<circle
			cx={end[0]}
			cy={end[1]}
			r="2"
			fill="var(--cat-1)"
		/>
	</svg>
	{#if last}
		<span class="last">{format(values.at(-1)!)}</span>
	{/if}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.sparkline {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			white-space: nowrap;
		}
		svg {
			flex-shrink: 0;
			overflow: visible;
		}
		.last {
			font-variant-numeric: tabular-nums;
		}
	}
</style>
