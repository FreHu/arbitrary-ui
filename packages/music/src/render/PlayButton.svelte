<script lang="ts">
	import type { Component } from 'svelte';

	/** The round play button of clips and note rolls; the icon (play, pause, stop) says what a click does. */
	let {
		icon: Icon,
		label,
		title,
		onclick
	}: {
		icon: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		label: string;
		title: string;
		onclick: () => void;
	} = $props();
</script>

<button
	class="grid size-7 shrink-0 place-items-center rounded-full bg-accent-solid text-white hover:brightness-110 dark:text-neutral-950"
	aria-label={label}
	{title}
	{onclick}
>
	<!-- Filled: solid shapes read better than outlines on the small round button. -->
	<Icon
		class="size-3.5 **:fill-current"
		aria-hidden="true"
	/>
</button>
