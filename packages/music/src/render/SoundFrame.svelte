<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		SOUND_ACCENT,
		SOUND_BG,
		type SoundFrameElement
	} from './sound-frame';

	/** Holds the dark box a picture of a sound is drawn in: its canvas, and what is laid over it. */
	let {
		canvas = $bindable(),
		tag = 'div',
		tall = false,
		full = false,
		class: className,
		children,
		...rest
	}: SoundFrameElement & {
		canvas?: HTMLCanvasElement;
		children?: Snippet;
	} = $props();
</script>

<svelte:element
	this={tag}
	class={[className, 'sound-frame', full ? 'full' : tall && 'tall']}
	style:--sound-bg={SOUND_BG}
	style:--sound-accent={SOUND_ACCENT}
	{...rest}
>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
	></canvas>
	{@render children?.()}
</svelte:element>
