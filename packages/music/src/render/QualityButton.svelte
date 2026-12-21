<script lang="ts">
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { onDestroy } from 'svelte';
	import IconAudioWaveform from '~icons/lucide/audio-waveform';
	import { t } from '../i18n/index';
	import { pictureWidth, QualityCheck } from './quality-check.svelte';
	import QualityReport from './QualityReport.svelte';
	import { albumCheckNearby, type NotChecked } from './quality-album.svelte';
	import { notCheckedText, percentText } from './quality-words';

	/**
	 * Shows a song's quality check: a button, then its progress, then what it found; at once when the
	 * list it is in was checked. `src` is the sound as written in the data.
	 */
	let { read, src }: { read: () => Promise<ArrayBuffer>; src: string } =
		$props();

	const s = settings();
	const check = new QualityCheck();
	const album = albumCheckNearby();
	const known = $derived(check.phase === 'idle' ? album?.of(src) : undefined);
	const phase = $derived(known?.phase ?? check.phase);
	const result = $derived(
		known?.phase === 'done' ? known.result : check.result
	);
	/** Says why there's no verdict: from the list's check, or this one's. */
	const notChecked = $derived.by((): NotChecked | undefined => {
		if (known && known.phase !== 'done') return known;
		if (check.phase === 'failed')
			return { phase: 'failed', failure: check.failure };
		if (check.phase === 'tooLong')
			return { phase: 'tooLong', needed: check.needed };
		return undefined;
	});
	let box = $state<HTMLElement>();
	const busy = $derived(
		['reading', 'decoding', 'analyzing'].includes(check.phase)
	);
	const percent = $derived(percentText(check.progress, s.format.locale));

	function start() {
		inBackground(check.run(read, pictureWidth(box?.clientWidth)), box);
	}

	onDestroy(() => check.destroy());
</script>

<div
	class="au-quality quality"
	bind:this={box}
>
	<div class="tool-row">
		{#if busy}
			<progress
				max="1"
				value={check.phase === 'analyzing' ? check.progress : undefined}
			></progress>
			<span
				class="readout"
				aria-live="polite"
			>
				{check.phase === 'analyzing'
					? t('music.quality.analyzing', { percent })
					: t(
							check.phase === 'reading'
								? 'music.quality.reading'
								: 'music.quality.decoding'
						)}
			</span>
			<button
				class="tool-button compact"
				onclick={() => check.cancel()}
			>
				{t('music.quality.cancel')}
			</button>
		{:else if phase !== 'done'}
			<button
				class="check tool-button tool-icon-button compact"
				{@attach tooltip(() => t('music.quality.checkTitle'))}
				onclick={start}
			>
				<IconAudioWaveform aria-hidden="true" />{t('music.quality.check')}
			</button>
		{/if}
	</div>
	{#if notChecked}
		<p class="error-note">{notCheckedText(notChecked, s.format.locale)}</p>
	{:else if phase === 'done' && result}
		<QualityReport
			{result}
			locale={s.format.locale}
		/>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.quality {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			min-width: 0;
		}
		/* Sits at the song's right edge, out of the way of what it says about itself. */
		.tool-row {
			justify-content: flex-end;
		}
		.check {
			gap: 0.375rem;
		}
		progress {
			width: 8rem;
			accent-color: var(--color-accent-solid);
		}
	}
</style>
