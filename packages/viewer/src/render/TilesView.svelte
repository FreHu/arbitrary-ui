<script lang="ts">
	// Objects as tiles in a grid, as a file manager shows icons: each a picture it holds, or the
	// icon a column's `icons` hint gives its value, over its name. The name is the title field's
	// value as a cell shows it, its link too; a right-click offers the host's actions on the row.
	import type { Component } from 'svelte';
	import IconArchive from '~icons/lucide/archive';
	import IconFile from '~icons/lucide/file';
	import IconFileCode from '~icons/lucide/file-code';
	import IconFileJson from '~icons/lucide/file-json';
	import IconFileText from '~icons/lucide/file-text';
	import IconFilm from '~icons/lucide/film';
	import IconFolder from '~icons/lucide/folder';
	import IconImage from '~icons/lucide/image';
	import IconMusic from '~icons/lucide/music';
	import IconTable from '~icons/lucide/table';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Hint, Path, TileIcon } from '@arbitrary-ui/core/infer/hints';
	import { titleRank } from '@arbitrary-ui/core/infer/shape';
	import { formatValue } from '@arbitrary-ui/core/infer/values';
	import ContextMenu from './ContextMenu.svelte';
	import { hintAt, settings } from './context';
	import type { MenuItem } from './menu';
	import Primitive from './Primitive.svelte';
	import TileThumb from './TileThumb.svelte';
	import { BUTTON } from './table-view';

	let {
		items,
		path,
		hint
	}: {
		items: Record<string, unknown>[];
		path: Path;
		hint: Hint | undefined;
	} = $props();

	const s = settings();

	const ICONS: Record<TileIcon, Component<{ class?: string }>> = {
		folder: IconFolder,
		file: IconFile,
		'file-text': IconFileText,
		'file-json': IconFileJson,
		'file-code': IconFileCode,
		table: IconTable,
		image: IconImage,
		music: IconMusic,
		video: IconFilm,
		archive: IconArchive
	};

	const SIZES = ['small', 'medium', 'large'] as const;
	let size = $state<(typeof SIZES)[number]>('medium');
	const SIZE_LABELS = {
		small: () => t('value.tilesSmall'),
		medium: () => t('value.tilesMedium'),
		large: () => t('value.tilesLarge')
	};
	const sizeLabel = (option: (typeof SIZES)[number]) => SIZE_LABELS[option]();

	/** Every field the rows have, in the order they first appear. */
	const keys = $derived([...new Set(items.flatMap((r) => Object.keys(r)))]);
	/** The field that names each tile: the `title` hint's, else the one that best reads as a name. */
	const titleKey = $derived.by(() => {
		if (hint?.title && keys.includes(hint.title)) return hint.title;
		let best = keys.find((k) => typeof items[0]?.[k] === 'string');
		let rank = 0;
		for (const k of keys)
			if (titleRank(k) > rank) [best, rank] = [k, titleRank(k)];
		return best;
	});
	/** Each field's hints, as a table's column has them. */
	const columnHints = $derived(
		new Map(keys.map((k) => [k, hintAt(s, [...path, 0, k])]))
	);

	/** The picture a row holds: from the opened folder by its path, or in the data. */
	function pictureOf(row: Record<string, unknown>) {
		for (const k of keys) {
			const v = row[k];
			if (typeof v !== 'string') continue;
			const f = formatValue(k, v, row);
			if (f.kind !== 'image') continue;
			if (f.local) return { local: f.local };
			if (f.inline && f.href) return { inline: f.href };
		}
		return undefined;
	}

	/** The icon a column's `icons` hint gives one of the row's values; a file's, else. */
	function iconOf(row: Record<string, unknown>) {
		for (const k of keys) {
			const name = columnHints.get(k)?.icons?.[String(row[k])];
			if (name) return ICONS[name];
		}
		return IconFile;
	}

	let menu = $state<{ x: number; y: number; items: MenuItem[] }>();
	function openMenu(e: MouseEvent, i: number) {
		const items = s.rowActions?.([...path, i]) ?? [];
		if (!items.length) return;
		e.preventDefault();
		menu = {
			x: e.clientX,
			y: e.clientY,
			items
		};
	}
</script>

<div class="au-tiles tiles">
	<div
		class="sizes"
		role="group"
		aria-label={t('value.tileSize')}
	>
		{#each SIZES as option (option)}
			<button
				class="{BUTTON} size"
				aria-pressed={size === option}
				onclick={() => (size = option)}
			>
				{sizeLabel(option)}
			</button>
		{/each}
	</div>
	<ul class="grid {size}">
		{#each items as row, i (i)}
			{@const picture = pictureOf(row)}
			{@const Icon = iconOf(row)}
			<li
				class="au-tile tile"
				oncontextmenu={(e) => openMenu(e, i)}
			>
				<div class="glyph">
					{#snippet icon()}
						<Icon class="icon" />
					{/snippet}
					{#if picture}
						<TileThumb
							source={picture}
							fallback={icon}
						/>
					{:else}
						{@render icon()}
					{/if}
				</div>
				{#if titleKey}
					<div class="name">
						<Primitive
							key={titleKey}
							value={row[titleKey]}
							parent={row}
							path={[...path, i, titleKey]}
							hint={columnHints.get(titleKey)}
							clamp
						/>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</div>

{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menu.items}
		onclose={() => (menu = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.sizes {
			display: flex;
			gap: 0.25rem;
			margin-bottom: 0.5rem;
		}
		.size[aria-pressed='true'] {
			background-color: var(--color-subtle);
			color: var(--color-ink);
		}
		.grid {
			--tile: 7rem;
			--glyph: 3.5rem;
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(var(--tile), 1fr));
			gap: 0.5rem;
			&.small {
				--tile: 5rem;
				--glyph: 2rem;
			}
			&.large {
				--tile: 11rem;
				--glyph: 7rem;
			}
		}
		.tile {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 0.375rem;
			min-width: 0;
			padding: 0.5rem 0.25rem;
			border-radius: var(--radius-md);
			text-align: center;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.glyph {
			display: flex;
			align-items: center;
			justify-content: center;
			width: var(--glyph);
			height: var(--glyph);
			color: var(--color-muted);
			& :global(.icon) {
				width: 100%;
				height: 100%;
				stroke-width: 1.25;
			}
		}
		.name {
			max-width: 100%;
			overflow-wrap: anywhere;
			font-size: var(--text-sm);
		}
	}
</style>
