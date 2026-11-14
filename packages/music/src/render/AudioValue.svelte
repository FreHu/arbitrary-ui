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
		class="au-audio au-audio-link url-link sound-link"
		href={sound.src}
		target="_blank"
		rel="noreferrer noopener"
		use:tooltip={t('music.webSoundLink', { url: sound.src })}
	>
		<IconMusic
			class="icon"
			aria-hidden="true"
		/>
		<span class="src">{sound.src}</span>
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

<style>
	@layer reset, base, components;
	@layer components {
		.sound-link {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
			max-width: 100%;
		}
		.sound-link :global(.icon) {
			flex-shrink: 0;
			width: 0.875rem;
			height: 0.875rem;
			color: var(--color-muted);
		}
		.src {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
