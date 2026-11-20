<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { Row } from '@arbitrary-ui/core/infer/shape';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import ObjectView from '@arbitrary-ui/viewer/render/ObjectView.svelte';
	import TableView from '@arbitrary-ui/viewer/render/TableView.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconChevronLeft from '~icons/lucide/chevron-left';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconX from '~icons/lucide/x';
	import { t } from '../i18n/index';
	import {
		DETAIL_COLUMNS,
		detailLabels,
		detailRows,
		galleryOrder,
		pictureName,
		pictureSource,
		type GalleryOrder
	} from '../infer/gallery';
	import PictureImage from './PictureImage.svelte';

	/**
	 * Shows rows that each hold a picture: their thumbnails, a click opening one large over the page,
	 * and their details in a table under them, whose search and filters narrow the thumbnails.
	 */
	let {
		pictures,
		pictureKey,
		path = [],
		depth = 0
	}: {
		pictures: Record<string, unknown>[];
		pictureKey: string;
		path?: Path;
		depth?: number;
	} = $props();

	/** Shows the table's names as text: the thumbnails above already show each picture. */
	const NAME_AS_TEXT = { name: { format: 'text' } } as const;
	const s = settings();
	const uid = $props.id();
	const sortLabel = `${uid}-sort`;
	let order = $state<GalleryOrder>('name');
	/** Holds the rows the table's search and filters leave; unset while they leave every one. */
	let matched = $state.raw<ReadonlySet<number>>();

	const names = $derived(
		pictures.map((row, i) => pictureName(row, pictureKey, i))
	);
	const sources = $derived(
		pictures.map((row) => pictureSource(row, pictureKey))
	);
	const ordered = $derived(galleryOrder(pictures, pictureKey, order));
	const shown = $derived(
		matched ? ordered.filter((i) => matched!.has(i)) : ordered
	);
	const rows = $derived(detailRows(pictures, pictureKey, s.format));

	function onmatched(left: Row[]) {
		matched =
			left.length === pictures.length
				? undefined
				: new Set(left.map((r) => Number(r.key)));
	}

	const caption = $derived(
		matched
			? t('pictures.gallery.countOf', {
					n: formatCount(shown.length, s.format.locale),
					total: formatCount(pictures.length, s.format.locale)
				})
			: t('pictures.gallery.count', {
					count: pictures.length,
					n: formatCount(pictures.length, s.format.locale)
				})
	);

	/** Marks thumbnails scrolled near enough to read their file. */
	const near = $state<Record<number, boolean>>({});
	/** Holds the thumbnails' buttons by their picture's index, to give focus back to. */
	const thumbs: Record<number, HTMLElement | undefined> = {};
	let observer: IntersectionObserver | undefined;
	$effect(() => () => observer?.disconnect());

	/** Marks a thumbnail near once it comes within a screen of the window, and stops watching it. */
	function thumb(node: HTMLElement, i: number) {
		thumbs[i] = node;
		observer ??= new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					near[Number((e.target as HTMLElement).dataset.index)] = true;
					observer?.unobserve(e.target);
				}
			},
			{ rootMargin: '100% 0px' }
		);
		node.dataset.index = String(i);
		observer.observe(node);
		return {
			destroy: () => {
				observer?.unobserve(node);
				if (thumbs[i] === node) thumbs[i] = undefined;
			}
		};
	}

	let dialog = $state<HTMLDialogElement>();
	/** Holds the picture shown large, by its index among the rows. */
	let open = $state<number>();
	const at = $derived(open === undefined ? -1 : shown.indexOf(open));

	function show(i: number) {
		open = i;
		if (!dialog?.open) dialog?.showModal();
	}

	function step(by: number) {
		if (at < 0 || !shown.length) return;
		open = shown[(at + by + shown.length) % shown.length];
	}

	/** Gives focus back to the thumbnail it shows when Esc, the button or the form closes it. */
	function closed() {
		const i = open;
		open = undefined;
		if (i !== undefined) thumbs[i]?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.key === 'ArrowLeft') step(-1);
		else if (e.key === 'ArrowRight') step(1);
		else return;
		e.preventDefault();
	}

	/** Returns what the large picture's details show: everything its row holds but the picture itself. */
	const details = (i: number) =>
		Object.fromEntries(
			Object.entries(pictures[i]).filter(([k]) => k !== pictureKey)
		);
</script>

<section class="au-gallery gallery">
	<div class="heading">
		<p class="count">{caption}</p>
		<div
			class="order"
			role="group"
			aria-labelledby={sortLabel}
		>
			<span
				id={sortLabel}
				class="sort-label"
			>
				{t('pictures.gallery.sortBy')}
			</span>
			<button
				class={['tool-button compact', order === 'name' && 'on']}
				aria-pressed={order === 'name'}
				onclick={() => (order = 'name')}
			>
				{t('pictures.gallery.byName')}
			</button>
			<button
				class={['tool-button compact', order === 'taken' && 'on']}
				aria-pressed={order === 'taken'}
				use:tooltip={t('pictures.gallery.byTakenTitle')}
				onclick={() => (order = 'taken')}
			>
				{t('pictures.gallery.byTaken')}
			</button>
		</div>
	</div>
	<ul class="au-gallery-grid grid">
		{#each shown as i (i)}
			{@const source = sources[i]}
			<li>
				<button
					class="au-gallery-thumb thumb"
					use:thumb={i}
					onclick={() => show(i)}
				>
					{#if source}
						<PictureImage
							{source}
							wanted={!!near[i]}
							class="image"
						/>
					{/if}
					<span class="name">{names[i]}</span>
				</button>
			</li>
		{/each}
	</ul>
	<TableView
		columns={DETAIL_COLUMNS}
		{rows}
		labels={detailLabels()}
		{path}
		depth={depth + 1}
		groupable={false}
		columnOverrides={NAME_AS_TEXT}
		{onmatched}
	/>
</section>

<dialog
	bind:this={dialog}
	class="au-gallery-picture modal large"
	aria-label={open === undefined ? undefined : names[open]}
	onclose={closed}
	{onkeydown}
>
	{#if open !== undefined}
		{@const source = sources[open]}
		<div class="bar">
			<h2 class="title">{names[open]}</h2>
			{#if at >= 0}
				<span class="position readout">
					{t('pictures.gallery.position', {
						at: formatCount(at + 1, s.format.locale),
						total: formatCount(shown.length, s.format.locale)
					})}
				</span>
			{/if}
			<button
				class="tool-button tool-icon-button compact"
				aria-label={t('pictures.gallery.previous')}
				use:tooltip={t('pictures.gallery.previousTitle')}
				onclick={() => step(-1)}
			>
				<IconChevronLeft aria-hidden="true" />
			</button>
			<button
				class="tool-button tool-icon-button compact"
				aria-label={t('pictures.gallery.next')}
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
		{#key open}
			<div class="body">
				<div class="frame">
					{#if source}
						<PictureImage
							{source}
							class="au-gallery-large whole"
						/>
					{/if}
				</div>
				<div class="details">
					<ObjectView
						value={details(open)}
						path={[...path, open]}
						depth={depth + 1}
					/>
				</div>
			</div>
		{/key}
	{/if}
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.gallery {
			display: flex;
			flex-direction: column;
			gap: 1rem;
			min-width: 0;
		}
		.heading {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 0.5rem;
		}
		.count {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.order {
			display: flex;
			align-items: center;
			gap: 0.375rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.sort-label {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		.grid {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
			gap: 0.75rem;
		}
		.thumb {
			display: flex;
			flex-direction: column;
			gap: 0.25rem;
			width: 100%;
			padding: 0.25rem;
			border-radius: var(--radius-md);
			text-align: left;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
		.thumb :global(.image) {
			width: 100%;
			aspect-ratio: 4 / 3;
			border-radius: var(--radius-sm);
			object-fit: cover;
		}
		.name {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-ink-soft);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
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
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 600;
		}
		.position {
			margin-right: 0.5rem;
		}
		/* Puts the picture beside its details where there's room, else above them. */
		.body {
			flex: 1;
			min-height: 0;
			display: flex;
			flex-direction: column;
			gap: 1rem;
			overflow-y: auto;
			@media (width >= 60rem) {
				display: grid;
				grid-template-columns: minmax(0, 1fr) minmax(16rem, 24rem);
				overflow: hidden;
			}
		}
		.frame {
			display: flex;
			align-items: center;
			justify-content: center;
			min-height: 0;
			min-width: 0;
		}
		.frame :global(.whole) {
			max-width: 100%;
			max-height: 75vh;
			object-fit: contain;
			@media (width >= 60rem) {
				max-height: 100%;
			}
		}
		.frame :global(.pending),
		.frame :global(.unreadable) {
			width: 100%;
			aspect-ratio: 4 / 3;
		}
		.details {
			min-width: 0;
			@media (width >= 60rem) {
				overflow-y: auto;
			}
		}
	}
</style>
