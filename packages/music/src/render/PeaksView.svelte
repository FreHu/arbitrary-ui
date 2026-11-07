<script lang="ts">
	import type { Peaks } from '../infer/audio';
	import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import { clock } from './audio';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import Waveform from './Waveform.svelte';

	let { model: peaks }: ViewProps<Peaks> = $props();
	const s = settings();
</script>

<div class="au-peaks flex max-w-3xl min-w-0 flex-col gap-1">
	<Waveform
		{peaks}
		progress={1}
		class="h-20 w-full"
	/>
	<span class="text-xs text-muted tabular-nums">
		{#if peaks.duration}
			{@const timed = (duration: string) =>
				t('music.value.waveformTimed', {
					count: peaks.min.length,
					n: peaks.min.length.toLocaleString(s.format.locale),
					duration
				})}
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
