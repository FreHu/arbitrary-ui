<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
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
	class="grid size-7 shrink-0 place-items-center rounded-full bg-accent-solid text-on-accent hover:brightness-110"
	aria-label={label}
	use:tooltip={title}
	{onclick}
>
	<!-- Filled: solid shapes read better than outlines on the small round button. -->
	<Icon
		class="size-3.5 **:fill-current"
		aria-hidden="true"
	/>
</button>
