<script lang="ts">
	// Shows a clock time, 1:32, that a screen reader says as a length: "1 minute, 32 seconds". With
	// `of`, where playback is: 0:03 / 1:32, said "3 seconds of 1 minute, 32 seconds".
	import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import { clock } from './audio';

	let {
		seconds,
		of,
		short
	}: {
		seconds: number;
		/** Holds the whole length, when `seconds` is how far into it. */
		of?: number;
		/** Shows tenths of a second, "2.5 s"; by default under ten seconds of the whole. */
		short?: boolean;
	} = $props();
	const tenths = $derived(short ?? (of ?? seconds) < 10);
</script>

{#if of === undefined}
	<span aria-hidden="true">{clock(seconds, tenths)}</span>
	<span class="sr-only">{spokenLength(seconds, tenths)}</span>
{:else}
	<span aria-hidden="true">{clock(seconds, tenths)} / {clock(of, tenths)}</span>
	<span class="sr-only">
		{t('music.elapsedOf', {
			time: spokenLength(seconds, tenths),
			length: spokenLength(of, tenths)
		})}
	</span>
{/if}
