<script lang="ts">
	import type { Notes } from '../infer/sounds';
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import PianoRoll from './PianoRoll.svelte';

	let { model, depth }: ViewProps<Notes> = $props();
</script>

<!-- Only the document's own roll starts open; ones further in start as a title line. -->
<PianoRoll
	notes={model}
	collapsed={depth > 0}
/>
