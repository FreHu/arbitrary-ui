<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/infer/intl';
	import { spokenLength } from '@arbitrary-ui/core/i18n/language.svelte';
	import { t } from '../i18n/index';
	import IconAudioLines from '~icons/lucide/audio-lines';
	import { clock } from './audio';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import ClockTime from './ClockTime.svelte';
	import ObjectView from '@arbitrary-ui/viewer/render/ObjectView.svelte';
	import { provideQueue } from './playback.svelte';
	import { untrack } from 'svelte';

	/**
	 * Rows that each hold a sound, played one after another: the track being played across the
	 * page with what it says about itself (and its lyrics), the songs listed under it.
	 */
	let {
		tracks,
		soundKey,
		path = [],
		depth = 0
	}: {
		tracks: Record<string, unknown>[];
		soundKey: string;
		path?: Path;
		depth?: number;
	} = $props();

	const s = settings();
	let at = $state(0);
	let autoplay = $state(false);

	function play(i: number) {
		if (i === at) return;
		at = i;
		autoplay = true;
	}

	provideQueue(
		{
			get autoplay() {
				return autoplay;
			},
			ended() {
				if (at < tracks.length - 1) play(at + 1);
			}
		},
		untrack(() => path.length) + 1
	);

	const text = (v: unknown) =>
		typeof v === 'string' || typeof v === 'number' ? String(v) : undefined;
	const titleOf = (row: Record<string, unknown>) =>
		text(row.title)
		?? text(row.name)
		?? String(row[soundKey])
			.split(/[/\\]/)
			.at(-1)!
			.replace(/\.\w+$/, '');
	const bylineOf = (row: Record<string, unknown>) =>
		[text(row.artist), text(row.album)].filter(Boolean).join(' · ');
	const coverOf = (row: Record<string, unknown>) =>
		typeof row.cover === 'string' && row.cover.startsWith('data:image/')
			? row.cover
			: undefined;
	const lengthOf = (row: Record<string, unknown>) =>
		typeof row.duration === 'number' ? row.duration : undefined;

	const anyCover = $derived(tracks.some((r) => coverOf(r)));
	/** The caption as shown, and as a screen reader says it: "48:10" read as a length. */
	const caption = $derived.by(() => {
		const count = tracks.length;
		const n = formatCount(count, s.format.locale);
		const lengths = tracks.map(lengthOf);
		if (!lengths.every((l) => l !== undefined)) {
			const text = t('music.songs', { count, n });
			return { shown: text, said: text };
		}
		const total = lengths.reduce((a, b) => a + b, 0);
		return {
			shown: t('music.songsLength', {
				count,
				n,
				length: clock(total, false)
			}),
			said: t('music.songsLength', {
				count,
				n,
				length: spokenLength(total, false)
			})
		};
	});
</script>

<!-- The songs right of the track where there is room, else under it. -->
<section class="au-playlist playlist">
	{#key at}
		<ObjectView
			value={tracks[at]}
			path={[...path, at]}
			depth={depth + 1}
		/>
	{/key}
	<div class="songs">
		<p class="count">
			<span aria-hidden="true">{caption.shown}</span>
			<span class="sr-only">{caption.said}</span>
		</p>
		<ol class="au-tracks tracks">
			{#each tracks as row, i (i)}
				{@const cover = coverOf(row)}
				{@const byline = bylineOf(row)}
				{@const length = lengthOf(row)}
				<li>
					<button
						class={['au-track track', i === at && 'current']}
						aria-current={i === at || undefined}
						onclick={() => play(i)}
					>
						<span class="number readout">
							{#if i === at}<IconAudioLines
									class="playing"
									aria-hidden="true"
								/>{:else}{i + 1}{/if}
						</span>
						<!-- A track without a cover keeps its slot, so the titles line up. -->
						{#if cover}
							<img
								class="cover"
								src={cover}
								alt=""
							/>
						{:else if anyCover}
							<span class="cover blank"></span>
						{/if}
						<span class="names">
							<span class="title">
								{titleOf(row)}
							</span>
							{#if byline}
								<span class="byline">{byline}</span>
							{/if}
						</span>
						{#if length !== undefined}
							<span class="length readout">
								<ClockTime
									seconds={length}
									short={false}
								/>
							</span>
						{/if}
					</button>
				</li>
			{/each}
		</ol>
	</div>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.playlist {
			container-type: inline-size;
			display: flex;
			flex-direction: column;
			gap: 1.5rem;
			min-width: 0;
			@container (width >= 64rem) {
				display: grid;
				grid-template-columns: minmax(0, 1fr) minmax(15rem, 20rem);
				align-items: start;
				gap: 2rem;
			}
		}
		.songs {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			min-width: 0;
			@container (width >= 64rem) {
				position: sticky;
				top: 0.5rem;
				max-height: calc(100vh - 4rem);
				overflow-y: auto;
			}
		}
		.count {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.tracks {
			display: flex;
			flex-direction: column;
			max-width: 48rem;
		}
		.track {
			display: flex;
			align-items: center;
			gap: 0.75rem;
			width: 100%;
			padding: 0.375rem 0.5rem;
			border-radius: var(--radius-sm);
			text-align: left;
			&.current {
				background-color: var(--color-tint);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
		.number {
			flex-shrink: 0;
			width: 1.5rem;
			text-align: right;
		}
		.number :global(.playing) {
			margin-left: auto;
			width: 1rem;
			height: 1rem;
			color: var(--color-accent);
		}
		.cover {
			flex-shrink: 0;
			width: 2.25rem;
			height: 2.25rem;
			border-radius: var(--radius-sm);
			object-fit: cover;
			&.blank {
				background-color: var(--color-tint);
			}
		}
		.names {
			flex: 1;
			min-width: 0;
		}
		.title,
		.byline {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.title {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink);
			.current & {
				color: var(--color-accent);
			}
		}
		.byline {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.length {
			flex-shrink: 0;
		}
	}
</style>
