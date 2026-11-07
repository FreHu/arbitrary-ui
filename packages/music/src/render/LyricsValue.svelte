<script lang="ts">
	import type { LyricsFormatted } from '../core';
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import Lyrics from './Lyrics.svelte';

	let { f }: ValueProps = $props();
</script>

<Lyrics lyrics={(f as LyricsFormatted).data} />
