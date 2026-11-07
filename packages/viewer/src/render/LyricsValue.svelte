<script lang="ts">
	import type { LyricsFormatted } from '@arbitrary-ui/core/infer/music';
	import type { ValueProps } from '../plugins';
	import Lyrics from './Lyrics.svelte';

	let { f }: ValueProps = $props();
</script>

<Lyrics lyrics={(f as LyricsFormatted).data} />
