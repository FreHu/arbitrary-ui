<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { SELECT } from '@arbitrary-ui/viewer/render/table/table-view';
	import Value from '@arbitrary-ui/viewer/render/Value.svelte';
	import { t } from '../i18n/index';
	import {
		comparedDetails,
		pictureNames,
		pictureSources
	} from '../infer/gallery';
	import IconGrip from '~icons/lucide/chevrons-left-right';
	import PictureImage from './PictureImage.svelte';
	import { highlight, pixelsOf, twoColors } from './picture-diff';

	/**
	 * Compares two pictures (two screenshots of one page), each at its own size from the top left, in
	 * one of these modes:
	 * - Slider: one over the other, a handle dragged across shows the first on its left, the second on its right.
	 * - Fade: the first over the second, as see-through as the reader sets: what moved a little shows twice.
	 * - Difference: what changed lights up, what is the same goes black.
	 * - Highlight: every pixel that differs in red over a faded copy, counted.
	 * - Two colors: what stands out in the first red, in the second cyan, what both have gray.
	 * Their details compare under them, the differing ones marked.
	 */
	let {
		pictures,
		pictureKey,
		path = [],
		depth = 0
	}: {
		pictures: [Record<string, unknown>, Record<string, unknown>];
		pictureKey: string;
		path?: Path;
		depth?: number;
	} = $props();

	const MODES = [
		'slider',
		'fade',
		'difference',
		'highlight',
		'colors'
	] as const;
	type Mode = (typeof MODES)[number];
	const MODE_LABELS = {
		slider: () => t('pictures.compare.slider'),
		fade: () => t('pictures.compare.fade'),
		difference: () => t('pictures.compare.difference'),
		highlight: () => t('pictures.compare.highlight'),
		colors: () => t('pictures.compare.colors')
	} satisfies Record<Mode, () => string>;
	const modeLabel = (m: Mode) => MODE_LABELS[m]();
	/** Marks the modes computed from the pixels, drawn into a canvas over the pictures. */
	const computed = (m: Mode) => m === 'highlight' || m === 'colors';

	const s = settings();
	let mode = $state<Mode>('slider');
	/** Holds where the handle is, as a percentage of the width from the left. */
	let at = $state(50);
	/** Holds how much of the first picture shows over the second in Fade, in percent. */
	let fade = $state(50);

	const names = $derived(pictureNames(pictures, pictureKey));
	const sources = $derived(pictureSources(pictures, pictureKey));
	const size = (row: Record<string, unknown>) =>
		typeof row.width === 'number' && typeof row.height === 'number'
			? { width: row.width, height: row.height }
			: undefined;
	const sizes = $derived(pictures.map(size));
	/** Takes the frame's size from the larger picture in each direction, so neither is cut off. */
	const frame = $derived.by(() => {
		const [a, b] = sizes;
		if (!a || !b) return a ?? b ?? { width: 4, height: 3 };
		return {
			width: Math.max(a.width, b.width),
			height: Math.max(a.height, b.height)
		};
	});
	/**
	 * Gives a picture's box in the frame: its own size, from the top left, so two screenshots of one
	 * page line up however much each shows. One whose size isn't known fills the frame.
	 */
	const box = (i: number) => {
		const s = sizes[i];
		return s
			? `width: ${(100 * s.width) / frame.width}%; height: ${(100 * s.height) / frame.height}%`
			: 'width: 100%; height: 100%';
	};
	const details = $derived(comparedDetails(pictures, pictureKey, names));

	let firstLayer = $state<HTMLElement>();
	let secondLayer = $state<HTMLElement>();
	/** Holds what a computed mode drew, and for Highlight how many pixels differ. */
	let result = $state.raw<{ mode: Mode; image: ImageData; differ?: number }>();

	$effect(() => {
		const m = mode;
		const [a, b] = [firstLayer, secondLayer];
		if (!computed(m) || !a || !b || result?.mode === m) return;
		let gone = false;
		inBackground(
			Promise.all([drawnIn(a), drawnIn(b)]).then(async ([first, second]) => {
				const pixels = pixelsOf(first, second);
				const made =
					m === 'highlight'
						? await highlight(pixels)
						: { image: twoColors(pixels) };
				if (!gone) result = { mode: m, ...made };
			})
		);
		return () => {
			gone = true;
		};
	});

	/** Waits for the picture shown in `layer` to be decoded, however long its file takes to read. */
	function drawnIn(layer: HTMLElement): Promise<HTMLImageElement> {
		return new Promise((resolve) => {
			const check = () => {
				const img = layer.querySelector('img');
				if (!img) return false;
				inBackground(img.decode().then(() => resolve(img)));
				return true;
			};
			if (check()) return;
			const watch = new MutationObserver(() => {
				if (check()) watch.disconnect();
			});
			watch.observe(layer, { childList: true, subtree: true });
		});
	}

	/** Draws a computed mode's pixels into its canvas. */
	function paint(canvas: HTMLCanvasElement, image: ImageData) {
		const put = (i: ImageData) => {
			canvas.width = i.width;
			canvas.height = i.height;
			canvas.getContext('2d')?.putImageData(i, 0, 0);
		};
		put(image);
		return { update: put };
	}

	const share = (differ: number, image: ImageData) =>
		numberFormat(s.format.locale, {
			style: 'percent',
			maximumFractionDigits: 2
		}).format(differ / (image.width * image.height));
</script>

<section
	class="au-picture-compare compare"
	style:--frame-ratio={frame.width / frame.height}
>
	<div class="heading">
		{#if mode === 'fade'}
			<input
				class="fade-amount"
				type="range"
				min="0"
				max="100"
				aria-label={t('pictures.compare.fadeHandle', {
					first: names[0],
					second: names[1]
				})}
				bind:value={fade}
			/>
		{/if}
		<select
			class={SELECT}
			aria-label={t('pictures.compare.modes')}
			bind:value={mode}
		>
			{#each MODES as m (m)}
				<option value={m}>{modeLabel(m)}</option>
			{/each}
		</select>
	</div>
	<div class="names">
		<span class="name">{names[0]}</span>
		<span class="name">{names[1]}</span>
	</div>
	<div
		class={['au-picture-compare-frame frame', mode]}
		style:aspect-ratio="{frame.width} / {frame.height}"
		style:--at="{at}%"
		style:--fade={fade / 100}
	>
		{#if sources[1]}
			<div
				class="layer under"
				bind:this={secondLayer}
			>
				<div
					class="picture"
					style={box(1)}
				>
					<PictureImage
						source={sources[1]}
						class="image"
					/>
				</div>
			</div>
		{/if}
		{#if sources[0]}
			<!-- The window slides one way and the picture in it back the other: moving the handle only
				 moves what is already drawn, no picture is drawn again. -->
			<div
				class="layer over"
				bind:this={firstLayer}
			>
				<div class="layer back">
					<div
						class="picture"
						style={box(0)}
					>
						<PictureImage
							source={sources[0]}
							class="image"
						/>
					</div>
				</div>
			</div>
		{/if}
		{#if computed(mode) && result?.mode === mode}
			<canvas
				class="layer result"
				use:paint={result.image}
			></canvas>
		{/if}
		{#if mode === 'slider'}
			<div
				class="layer track"
				aria-hidden="true"
			>
				<div class="handle">
					<span class="knob"><IconGrip /></span>
				</div>
			</div>
			<input
				class="range"
				type="range"
				min="0"
				max="100"
				step="0.1"
				aria-label={t('pictures.compare.handle', {
					first: names[0],
					second: names[1]
				})}
				bind:value={at}
			/>
		{/if}
	</div>
	{#if computed(mode)}
		<p class="note small-note">
			{#if result?.mode !== mode}
				{t('pictures.compare.comparing')}
			{:else if mode === 'highlight' && result.differ !== undefined}
				{t('pictures.compare.differ', {
					count: result.differ,
					n: formatCount(result.differ, s.format.locale),
					share: share(result.differ, result.image)
				})}
			{:else}
				{t('pictures.compare.colorsLegend', {
					first: names[0],
					second: names[1]
				})}
			{/if}
		</p>
	{/if}
	<Value
		value={details}
		{path}
		depth={depth + 1}
		fieldOptions={{ view: 'pivot' }}
	/>
</section>

<style>
	@layer reset, base, components;
	@layer components {
		.compare {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			min-width: 0;
		}
		.heading {
			display: flex;
			align-items: center;
			justify-content: flex-end;
			gap: 0.75rem;
		}
		.fade-amount {
			width: min(12rem, 40%);
			accent-color: var(--color-accent-solid);
		}
		.note {
			margin: 0;
		}
		.names {
			display: flex;
			justify-content: space-between;
			gap: 1rem;
			width: min(100%, 80vh * var(--frame-ratio));
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-ink-soft);
		}
		.name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.frame {
			position: relative;
			width: min(100%, 80vh * var(--frame-ratio));
			border-radius: var(--radius-sm);
			overflow: hidden;
			background: repeating-conic-gradient(
					var(--color-tint) 0 25%,
					transparent 0 50%
				)
				0 0 / 1rem 1rem;
			user-select: none;
		}
		.layer {
			position: absolute;
			inset: 0;
		}
		.picture {
			position: absolute;
			top: 0;
			left: 0;
		}
		.picture :global(.image) {
			display: block;
			width: 100%;
			height: 100%;
		}
		/* Moves layers already drawn (translate), never clips them anew: a clip repaints the picture on every move. */
		.slider .over {
			overflow: hidden;
			translate: calc(var(--at) - 100%) 0;
			will-change: translate;
		}
		.slider .back {
			translate: calc(100% - var(--at)) 0;
			will-change: translate;
		}
		/* Lights up what differs: equal pixels subtract to black. */
		.difference {
			isolation: isolate;
		}
		.difference .under {
			background: black;
		}
		.difference .over {
			mix-blend-mode: difference;
		}
		.fade .over {
			opacity: var(--fade);
		}
		/* A computed mode draws over the pictures, which stay below as its source. */
		.result {
			width: 100%;
			height: 100%;
		}
		.track {
			translate: calc(var(--at) - 100%) 0;
			will-change: translate;
			pointer-events: none;
		}
		.handle {
			position: absolute;
			top: 0;
			bottom: 0;
			right: -1px;
			width: 2px;
			background: white;
			box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5);
		}
		.knob {
			position: absolute;
			top: 50%;
			left: 50%;
			width: 1.75rem;
			height: 1.75rem;
			translate: -50% -50%;
			display: grid;
			place-items: center;
			border-radius: 50%;
			background: white;
			color: black;
			box-shadow:
				0 0 0 1px rgb(0 0 0 / 0.5),
				0 1px 4px rgb(0 0 0 / 0.4);
		}
		/* Takes the drag and the arrow keys across the whole picture; the handle above draws it. */
		.range {
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			margin: 0;
			opacity: 0;
			cursor: ew-resize;
		}
		.frame:has(.range:focus-visible) .knob {
			outline: 2px solid var(--color-accent);
			outline-offset: 2px;
		}
	}
</style>
