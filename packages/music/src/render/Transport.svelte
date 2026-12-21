<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { t } from '../i18n/index';
	import IconPause from '~icons/lucide/pause';
	import IconPlay from '~icons/lucide/play';
	import IconSkipBack from '~icons/lucide/skip-back';
	import IconSkipForward from '~icons/lucide/skip-forward';

	/** Shows the song before, play or pause, the song after: the status bar's player and an album's list. */
	let {
		playing,
		hasNext,
		onprevious,
		ontoggle,
		onnext
	}: {
		playing: boolean;
		hasNext: boolean;
		onprevious: () => void;
		ontoggle: () => void;
		onnext: () => void;
	} = $props();
</script>

<button
	class="icon-button au-transport-previous"
	aria-label={t('music.bar.previous')}
	{@attach tooltip(() => t('music.bar.previousTitle'))}
	onclick={onprevious}
>
	<IconSkipBack aria-hidden="true" />
</button>
<button
	class="icon-button"
	aria-label={playing ? t('music.pause') : t('music.play')}
	onclick={ontoggle}
>
	{#if playing}<IconPause aria-hidden="true" />{:else}<IconPlay
			aria-hidden="true"
		/>{/if}
</button>
<button
	class="icon-button"
	aria-label={t('music.bar.next')}
	disabled={!hasNext}
	onclick={onnext}
>
	<IconSkipForward aria-hidden="true" />
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.icon-button :global(svg) {
			display: block;
			width: 1rem;
			height: 1rem;
		}
	}
</style>
