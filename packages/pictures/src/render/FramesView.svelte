<script lang="ts">
	import { durationText } from '@arbitrary-ui/core/infer/durations';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { ViewProps } from '@arbitrary-ui/viewer/plugins';
	import { revealBelow, settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconChevronLeft from '~icons/lucide/chevron-left';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { tick, untrack } from 'svelte';
	import IconX from '~icons/lucide/x';
	import { t } from '../i18n/index';
	import type { FramesModel } from '../infer/frames';
	import { decodesFrames, FrameDecoder } from './frame-decoder';

	/**
	 * Shows an animated picture's frames as a filmstrip above their table, each whole (the frames
	 * before it laid under it), decoded in order as the strip scrolls near them. A click shows one
	 * large, over the page; the arrow keys step through them. Shows nothing where the browser can't
	 * decode the frames one by one, or for a picture in the data rather than in a file.
	 */
	let { model, path }: ViewProps<FramesModel> = $props();

	const s = settings();
	const file = new FileBeside(s, () =>
		'local' in model.source ? model.source.local : undefined
	);
	const count = $derived(model.startsMs.length);
	let decoder = $state.raw<FrameDecoder>();
	/** Holds the thumbnails decoded so far, in order: a frame needs the ones before it. */
	let thumbs = $state.raw<ImageBitmap[]>([]);
	/** Holds the highest frame scrolled near, which the decoding runs up to. */
	let wanted = $state(0);

	$effect(() => {
		const blob = file.blob;
		const type = model.mimeType;
		if (!blob) return;
		let gone = false;
		let made: FrameDecoder | undefined;
		inBackground(
			decodesFrames(type).then((yes) => {
				if (!yes || gone) return;
				decoder = made = new FrameDecoder(blob, type);
			})
		);
		return () => {
			gone = true;
			made?.close();
			for (const b of thumbs) b.close();
			thumbs = [];
			decoder = undefined;
		};
	});

	let decoding = false;
	$effect(() => {
		if (decoder && thumbs.length <= Math.min(wanted, count - 1) && !decoding)
			inBackground(decodeUpTo(decoder));
	});

	/** Decodes thumbnails in order until the one wanted, one at a time. */
	async function decodeUpTo(d: FrameDecoder) {
		decoding = true;
		try {
			while (d === decoder && thumbs.length <= Math.min(wanted, count - 1)) {
				const b = await d.thumbnail(thumbs.length);
				if (!b) return;
				if (d !== decoder) b.close();
				else thumbs = [...thumbs, b];
			}
		} finally {
			decoding = false;
		}
	}

	let strip = $state<HTMLElement>();
	let observer: IntersectionObserver | undefined;
	$effect(() => () => observer?.disconnect());

	/** Marks a frame wanted once it comes within the strip's width of showing, and keeps its button to give focus back to. */
	function near(node: HTMLElement, i: number) {
		observer ??= new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					if (e.isIntersecting)
						wanted = Math.max(
							wanted,
							Number((e.target as HTMLElement).dataset.index)
						);
			},
			{ root: strip, rootMargin: '0px 100%' }
		);
		node.dataset.index = String(i);
		thumbButtons[i] = node;
		observer.observe(node);
		return {
			destroy: () => {
				observer?.unobserve(node);
				if (thumbButtons[i] === node) thumbButtons[i] = undefined;
			}
		};
	}

	function draw(canvas: HTMLCanvasElement, bitmap: ImageBitmap) {
		const put = (b: ImageBitmap) => {
			canvas.width = b.width;
			canvas.height = b.height;
			canvas.getContext('2d')?.drawImage(b, 0, 0);
		};
		put(bitmap);
		return { update: put };
	}

	const time = (ms: number) => durationText(ms, s.format).text;

	let dialog = $state<HTMLDialogElement>();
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

	function show(i: number) {
		open = i;
		if (!dialog?.open) dialog?.showModal();
	}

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

	/** Gives focus back to the frame's thumbnail when the large view closes. */
	function closed() {
		const i = open;
		open = undefined;
		if (i !== undefined) thumbButtons[i]?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.key === 'ArrowLeft') step(-1);
		else if (e.key === 'ArrowRight') step(1);
		else return;
		e.preventDefault();
	}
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
					class={['au-frames-thumb thumb', picked === i && 'picked']}
					aria-label={t('pictures.frames.frame', {
						n: formatCount(i + 1, s.format.locale),
						time: time(startMs)
					})}
					use:near={i}
					onclick={() => show(i)}
				>
					{#if thumbs[i]}
						<canvas
							class="image"
							use:draw={thumbs[i]}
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

	<dialog
		bind:this={dialog}
		class="au-frames-large modal large"
		aria-label={open === undefined
			? undefined
			: t('pictures.frames.position', {
					at: formatCount(open + 1, s.format.locale),
					total: formatCount(count, s.format.locale)
				})}
		onclose={closed}
		{onkeydown}
	>
		{#if open !== undefined}
			<div class="bar">
				<h2 class="title">
					{t('pictures.frames.position', {
						at: formatCount(open + 1, s.format.locale),
						total: formatCount(count, s.format.locale)
					})}
					<span class="readout">{time(model.startsMs[open])}</span>
				</h2>
				<button
					class="tool-button tool-icon-button compact"
					aria-label={t('pictures.frames.previous')}
					use:tooltip={t('pictures.gallery.previousTitle')}
					onclick={() => step(-1)}
				>
					<IconChevronLeft aria-hidden="true" />
				</button>
				<button
					class="tool-button tool-icon-button compact"
					aria-label={t('pictures.frames.next')}
					use:tooltip={t('pictures.gallery.nextTitle')}
					onclick={() => step(1)}
				>
					<IconChevronRight aria-hidden="true" />
				</button>
				<button
					class="tool-button tool-icon-button compact"
					aria-label={t('pictures.gallery.close')}
					use:tooltip={t('pictures.gallery.closeTitle')}
					onclick={() => dialog?.close()}
				>
					<IconX aria-hidden="true" />
				</button>
			</div>
			<div class="frame">
				<canvas
					class="whole"
					bind:this={large}
				></canvas>
			</div>
		{/if}
	</dialog>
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
			display: flex;
			flex-direction: column;
			gap: 0.125rem;
			padding: 0.25rem;
			border-radius: var(--radius-md);
			text-align: left;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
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
		.large {
			width: calc(100vw - 2rem);
			max-width: none;
			height: calc(100vh - 2rem);
			max-height: none;
			padding: 0.75rem 1rem 1rem;
			&[open] {
				display: flex;
				flex-direction: column;
				gap: 0.75rem;
			}
		}
		.bar {
			display: flex;
			align-items: center;
			gap: 0.375rem;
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
