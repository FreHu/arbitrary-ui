<script lang="ts">
	import type { AudioFormatted } from '../core';
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import AudioClip from './AudioClip.svelte';
	import { stageDepth } from './playback.svelte';

	let { f, parent, path }: ValueProps = $props();
	const sound = $derived((f as AudioFormatted).data);
	const stage = stageDepth();

	/** Reads a sound's title and artist from the object holding it: what a full-screen picture names. */
	function songHeading(of: unknown): string | undefined {
		if (typeof of !== 'object' || of === null) return undefined;
		const o = of as Record<string, unknown>;
		const parts = [o.title ?? o.name, o.artist].filter(
			(p): p is string => typeof p === 'string' && !!p
		);
		return parts.length ? parts.join(' · ') : undefined;
	}
</script>

<!-- Makes a player per sound: another song in this place starts afresh, its own waveform, time and
     picture, not the last one's. -->
{#key sound.src}
	<AudioClip
		{sound}
		caption={f.text}
		stage={path !== undefined && path.length <= stage + 1}
		heading={songHeading(parent)}
	/>
{/key}
