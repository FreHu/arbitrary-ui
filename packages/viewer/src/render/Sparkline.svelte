<script lang="ts">
	import { tooltip } from './tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import './palette.css';

	let {
		values,
		format,
		last = true
	}: {
		values: number[];
		format: (n: number) => string;
		/** The latest value beside the line, as a table cell reads it. */
		last?: boolean;
	} = $props();

	const W = 80;
	const H = 20;
	const lo = $derived(Math.min(...values));
	const hi = $derived(Math.max(...values));
	const at = (v: number, i: number) => {
		const x = (i / (values.length - 1)) * (W - 4) + 2;
		const y = hi === lo ? H / 2 : H - 2 - ((v - lo) / (hi - lo)) * (H - 4);
		return [x, y] as const;
	};
	const points = $derived(values.map((v, i) => at(v, i).join(',')).join(' '));
	const end = $derived(at(values.at(-1)!, values.length - 1));
	/** Shown on hover: every value, up to a screenful. */
	const SHOWN = 60;
	const listed = $derived(
		values.slice(0, SHOWN).map(format).join(', ')
			+ (values.length > SHOWN
				? `, ${t('value.moreItems', { n: values.length - SHOWN })}`
				: '')
	);
</script>

<span
	class="au-sparkline inline-flex items-center gap-1.5 whitespace-nowrap"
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
		class="shrink-0 overflow-visible"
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
		<span class="tabular-nums">{format(values.at(-1)!)}</span>
	{/if}
</span>
