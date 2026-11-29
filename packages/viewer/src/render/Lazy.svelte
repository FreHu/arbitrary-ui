<script
	lang="ts"
	generics="P extends Record<string, unknown>"
>
	// Draws a component whose code loads when it first shows (see lazy.ts): nothing until its chunk
	// has arrived, then the component with the props it was given, as they change.
	import type { Component } from 'svelte';
	import { inBackground } from './in-background';
	import type { Loaded } from './lazy';

	let { loaded, props }: { loaded: Loaded<P>; props: P } = $props();

	/** Holds the component once this instance has loaded it; one loaded before draws at once. */
	let fetched = $state<Component<P>>();
	const Shown = $derived(fetched ?? loaded.component);
	$effect(() => {
		if (Shown) return;
		inBackground(loaded.load().then((c) => (fetched = c)));
	});
</script>

{#if Shown}
	<Shown {...props} />
{/if}
