<script lang="ts">
	import type { Lyrics as Lrc } from '../infer/lrc';
	import Lyrics from './Lyrics.svelte';
	import { providePlayback } from './playback.svelte';

	/** Shows lyrics with no sound beside them: their lines and times, following nothing. */
	let { lyrics }: { lyrics: Lrc } = $props();

	providePlayback();
</script>

<Lyrics {lyrics} />
