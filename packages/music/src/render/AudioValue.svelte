<script lang="ts">
	// The link points at a URL from the user's data, never at an app route.
	/* eslint-disable svelte/no-navigation-without-resolve */
	import type { AudioFormatted } from '../core';
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconMusic from '~icons/lucide/music';
	import { t } from '../i18n/index';
	import AudioClip from './AudioClip.svelte';
	import { stageDepth } from './playback.svelte';

	let { f, parent, path }: ValueProps = $props();
	const sound = $derived((f as AudioFormatted).data);
	const stage = stageDepth();
	const s = settings();
	/** A sound on the web where the host's page can't load one: the link opens it in the browser. */
	const linkOnly = $derived(
		!!s.blocksWebMedia && !sound.inline && !sound.local
	);

	/** A sound's title and artist, from the object holding it: what a full-screen picture names. */
	function songHeading(of: unknown): string | undefined {
		if (typeof of !== 'object' || of === null) return undefined;
		const o = of as Record<string, unknown>;
		const parts = [o.title ?? o.name, o.artist].filter(
			(p): p is string => typeof p === 'string' && !!p
		);
		return parts.length ? parts.join(' · ') : undefined;
	}
</script>

{#if linkOnly}
	<a
		class="au-audio au-audio-link inline-flex max-w-full items-center gap-1.5 text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
		href={sound.src}
		target="_blank"
		rel="noreferrer noopener"
		use:tooltip={t('music.webSoundLink', { url: sound.src })}
	>
		<IconMusic
			class="size-3.5 shrink-0 text-muted"
			aria-hidden="true"
		/>
		<span class="min-w-0 truncate">{sound.src}</span>
	</a>
{:else}
	<!-- A player per sound: another song in this place starts afresh, its own waveform, time and
	     picture, not the last one's. -->
	{#key sound.src}
		<AudioClip
			{sound}
			caption={f.text}
			stage={path !== undefined && path.length <= stage + 1}
			heading={songHeading(parent)}
		/>
	{/key}
{/if}
