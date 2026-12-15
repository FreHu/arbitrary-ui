<script lang="ts">
	import type { Peaks } from '../infer/sounds';
	import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import { clock } from './audio';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import Waveform from './Waveform.svelte';

	let { model: peaks }: ViewProps<Peaks> = $props();
	const s = settings();
</script>

<div class="au-peaks peaks">
	<Waveform
		{peaks}
		progress={1}
		class="whole"
	/>
	<span class="readout">
		{#if peaks.duration}
			{const timed = $derived((duration: string) =>
				t('music.value.waveformTimed', {
					count: peaks.min.length,
					n: peaks.min.length.toLocaleString(s.format.locale),
					duration
				})
			)}
			<span aria-hidden="true">{timed(clock(peaks.duration))}</span>
			<span class="sr-only">
				{timed(spokenLength(peaks.duration, peaks.duration < 10))}
			</span>
		{:else}
			{t('music.value.waveform', {
				count: peaks.min.length,
				n: peaks.min.length.toLocaleString(s.format.locale)
			})}
		{/if}
	</span>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.peaks {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
			max-width: 48rem;
		}
		.peaks :global(.au-waveform.whole) {
			width: 100%;
			height: 5rem;
		}
	}
</style>
