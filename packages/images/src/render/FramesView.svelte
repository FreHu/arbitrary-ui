<script lang="ts">
	import { durationText } from '@arbitrary-ui/core/infer/values/durations';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import { revealBelow, settings } from '@arbitrary-ui/viewer/render/context';
	import { AsyncValue } from '@arbitrary-ui/viewer/render/async-value.svelte.ts';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tick, untrack } from 'svelte';
	import { t } from '../i18n/index';
	import type { FramesModel } from '../infer/frames';
	import { drawBitmap } from './thumbnail';
	import { decodesFrames, FrameDecoder } from './frame-decoder';
	import LargeView from './LargeView.svelte';

	/**
	 * Shows an animated image's frames as a filmstrip above their table, each whole (the frames
	 * before it laid under it), decoded in order as the strip scrolls near them. A click shows one
	 * large, over the page; the arrow keys step through them. Shows nothing where the browser can't
	 * decode the frames one by one, or for an image in the data rather than in a file.
	 */
	let { model, path }: ViewProps<FramesModel> = $props();

	const s = settings();
	const file = new FileBeside(s, () =>
		'local' in model.source ? model.source.local : undefined
	);
	const count = $derived(model.startsMs.length);
	const decoding = new AsyncValue(
		() => {
			const blob = file.blob;
			const type = model.mimeType;
			if (!blob) return undefined;
			return decodesFrames(type).then((yes) =>
				yes ? new FrameDecoder(blob, type) : undefined
			);
		},
		{ dispose: (d) => d.close() }
	);
	const decoder = $derived(decoding.current);
	/** Holds the thumbnails decoded so far, in order: a frame needs the ones before it. */
	let thumbs = $state.raw<ImageBitmap[]>([]);
	/** Holds the highest frame scrolled near, which the decoding runs up to. */
	let wanted = $state(0);
	// Another decoder (another file), or none: the thumbnails were the last one's.
	$effect(() => {
		void decoder;
		return () => {
			for (const b of thumbs) b.close();
			thumbs = [];
		};
	});

	/** Holds the decoder thumbnails are being decoded from; another one waits until it stops. */
	let decodingFrom = $state.raw<FrameDecoder>();
	$effect(() => {
		const d = decoder;
		if (d && thumbs.length <= Math.min(wanted, count - 1) && !decodingFrom)
			untrack(() => inBackground(decodeUpTo(d)));
	});

	/** Decodes thumbnails in order until the one wanted, one at a time. */
	async function decodeUpTo(d: FrameDecoder) {
		decodingFrom = d;
		try {
			while (d === decoder && thumbs.length <= Math.min(wanted, count - 1)) {
				const b = await d.thumbnail(thumbs.length);
				if (!b) return;
				if (d !== decoder) b.close();
				else thumbs = [...thumbs, b];
			}
		} finally {
			decodingFrom = undefined;
		}
	}

	let strip = $state<HTMLElement>();
	let observer: IntersectionObserver | undefined;
	$effect(() => () => observer?.disconnect());

	/** Marks a frame wanted once it comes within the strip's width of showing, and keeps its button to give focus back to. */
	const near = (i: number) => (node: HTMLElement) => {
		// The strip is read once, for the observer's root: a frame isn't watched again when it changes.
		observer ??= new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					if (e.isIntersecting)
						wanted = Math.max(
							wanted,
							Number((e.target as HTMLElement).dataset.index)
						);
			},
			{ root: untrack(() => strip), rootMargin: '0px 100%' }
		);
		node.dataset.index = String(i);
		thumbButtons[i] = node;
		observer.observe(node);
		return () => {
			observer?.unobserve(node);
			if (thumbButtons[i] === node) thumbButtons[i] = undefined;
		};
	};

	const time = (ms: number) => durationText(ms, s.format).text;
	const position = (i: number) =>
		t('images.frames.position', {
			at: formatCount(i + 1, s.format.locale),
			total: formatCount(count, s.format.locale)
		});

	let large = $state<HTMLCanvasElement>();
	/** Holds the frame shown large, by its index. */
	let open = $state<number>();
	const thumbButtons: (HTMLElement | undefined)[] = [];
	/** Holds the frame a reveal (Alt+click on its row, where the host has no text to show it in) picked. */
	let picked = $state<number>();
	$effect(() => {
		const below = revealBelow(s.reveal, [...path, 'frames']);
		const i = below?.[0];
		if (typeof i !== 'number' || i < 0 || i >= count) return;
		picked = i;
		wanted = Math.max(
			untrack(() => wanted),
			i
		);
		// Once the strip shows (a reveal can come before the file is read), and its buttons with it.
		const at = strip;
		if (!at) return;
		inBackground(
			tick().then(() => {
				const button = thumbButtons[i];
				if (!button) return;
				// Along the strip only: the reveal itself brings the frame's row into view.
				at.scrollTo({
					left: button.offsetLeft - (at.clientWidth - button.offsetWidth) / 2,
					behavior: 'smooth'
				});
				button.focus({ preventScroll: true });
			})
		);
	});

	function step(by: number) {
		if (open === undefined) return;
		open = (open + by + count) % count;
	}

	$effect(() => {
		const i = open;
		const d = decoder;
		const canvas = large;
		if (i === undefined || !d || !canvas) return;
		let gone = false;
		inBackground(
			d.frame(i).then((frame) => {
				if (!frame) return;
				if (!gone) {
					canvas.width = frame.displayWidth;
					canvas.height = frame.displayHeight;
					canvas.getContext('2d')?.drawImage(frame, 0, 0);
				}
				frame.close();
			})
		);
		return () => {
			gone = true;
		};
	});
</script>

{#if decoder}
	<ul
		class="au-frames strip"
		bind:this={strip}
		style:--ratio={model.ratio}
	>
		{#each model.startsMs as startMs, i (i)}
			<li>
				<button
					class={[
						'au-frames-thumb thumb-button thumb',
						picked === i && 'picked'
					]}
					aria-label={t('images.frames.frame', {
						n: formatCount(i + 1, s.format.locale),
						time: time(startMs)
					})}
					{@attach near(i)}
					onclick={() => (open = i)}
				>
					{#if thumbs[i]}
						<canvas
							class="image"
							{@attach drawBitmap(thumbs[i])}
						></canvas>
					{:else}
						<span class="image pending"></span>
					{/if}
					<span class="caption">
						<span class="number">{formatCount(i + 1, s.format.locale)}</span>
						<span class="time">{time(startMs)}</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>

	<LargeView
		bind:open
		class="au-frames-large"
		label={open === undefined ? undefined : position(open)}
		previous={t('images.frames.previous')}
		next={t('images.frames.next')}
		onstep={step}
		thumbOf={(i) => thumbButtons[i]}
	>
		{#snippet title(i)}
			<h2 class="title">
				{position(i)}
				<span class="readout">{time(model.startsMs[i])}</span>
			</h2>
		{/snippet}
		<div class="frame">
			<canvas
				class="whole"
				bind:this={large}
			></canvas>
		</div>
	</LargeView>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.strip {
			display: flex;
			gap: 0.5rem;
			overflow-x: auto;
			padding-bottom: 0.25rem;
		}
		.thumb {
			gap: 0.125rem;
		}
		.picked {
			outline: 2px solid var(--color-accent);
			outline-offset: -2px;
		}
		.image {
			display: block;
			height: 6rem;
			aspect-ratio: var(--ratio);
			border-radius: var(--radius-sm);
		}
		.pending {
			background-color: var(--color-tint);
		}
		.caption {
			display: flex;
			justify-content: space-between;
			gap: 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-ink-soft);
		}
		.number {
			font-weight: 600;
		}
		.title {
			flex: 1;
			display: flex;
			align-items: baseline;
			gap: 0.75rem;
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 600;
		}
		.frame {
			flex: 1;
			min-height: 0;
			display: flex;
			align-items: center;
			justify-content: center;
		}
		.whole {
			max-width: 100%;
			max-height: 100%;
			object-fit: contain;
		}
	}
</style>
