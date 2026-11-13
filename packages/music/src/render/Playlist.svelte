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
<section
	class="au-playlist @container flex min-w-0 flex-col gap-6 @5xl:grid @5xl:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)] @5xl:items-start @5xl:gap-8"
>
	{#key at}
		<ObjectView
			value={tracks[at]}
			path={[...path, at]}
			depth={depth + 1}
		/>
	{/key}
	<div
		class="flex min-w-0 flex-col gap-1 @5xl:sticky @5xl:top-2 @5xl:max-h-[calc(100vh-4rem)] @5xl:overflow-y-auto"
	>
		<p class="text-xs text-muted">
			<span aria-hidden="true">{caption.shown}</span>
			<span class="sr-only">{caption.said}</span>
		</p>
		<ol class="au-tracks flex max-w-3xl flex-col">
			{#each tracks as row, i (i)}
				{@const cover = coverOf(row)}
				{@const byline = bylineOf(row)}
				{@const length = lengthOf(row)}
				<li>
					<button
						class={[
							'au-track flex w-full items-center gap-3 rounded px-2 py-1.5 text-left hover:bg-tint',
							i === at && 'bg-tint'
						]}
						aria-current={i === at || undefined}
						onclick={() => play(i)}
					>
						<span
							class="w-6 shrink-0 text-right text-xs text-muted tabular-nums"
						>
							{#if i === at}<IconAudioLines
									class="ml-auto size-4 text-accent"
									aria-hidden="true"
								/>{:else}{i + 1}{/if}
						</span>
						<!-- A track without a cover keeps its slot, so the titles line up. -->
						{#if cover}
							<img
								class="size-9 shrink-0 rounded object-cover"
								src={cover}
								alt=""
							/>
						{:else if anyCover}
							<span class="size-9 shrink-0 rounded bg-tint"></span>
						{/if}
						<span class="min-w-0 flex-1">
							<span
								class={[
									'block truncate text-sm',
									i === at ? 'text-accent' : 'text-ink'
								]}
							>
								{titleOf(row)}
							</span>
							{#if byline}
								<span class="block truncate text-xs text-muted">{byline}</span>
							{/if}
						</span>
						{#if length !== undefined}
							<span class="shrink-0 text-xs text-muted tabular-nums">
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
