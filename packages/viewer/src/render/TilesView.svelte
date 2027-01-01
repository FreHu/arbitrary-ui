<script lang="ts">
	// Shows objects as tiles in a grid, as a file manager shows icons: each an image it holds, or the
	// icon a column's `icons` option gives its value, over its name. The name is the title field's
	// value as shown in a cell, its link too; a right-click offers the host's actions on the row.
	import type { Component } from 'svelte';
	import IconArchive from '~icons/lucide/archive';
	import IconBookOpen from '~icons/lucide/book-open';
	import IconFilePlus from '~icons/lucide/file-plus';
	import IconClipboard from '~icons/lucide/clipboard';
	import IconFolderPlus from '~icons/lucide/folder-plus';
	import IconSparkles from '~icons/lucide/sparkles';
	import IconCircleAlert from '~icons/lucide/circle-alert';
	import IconLock from '~icons/lucide/lock';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import IconFile from '~icons/lucide/file';
	import IconFileCode from '~icons/lucide/file-code';
	import IconFileJson from '~icons/lucide/file-json';
	import IconFileText from '~icons/lucide/file-text';
	import IconFilm from '~icons/lucide/film';
	import IconFolder from '~icons/lucide/folder';
	import IconImage from '~icons/lucide/image';
	import IconMusic from '~icons/lucide/music';
	import IconTable from '~icons/lucide/table';
	import {
		EACH,
		type FieldOptions,
		type Path,
		type TileIcon,
		optionsAt
	} from '@arbitrary-ui/core/infer/aui';
	import { type Row } from '@arbitrary-ui/core/infer/shape';
	import { titleRank } from '@arbitrary-ui/core/infer/title-rank';
	import ContextMenu from './ContextMenu.svelte';
	import { countFormatter, settings } from './context';
	import { viewLabel } from './view-label';
	import { Paged } from './table/paged.svelte';
	import Pager from './table/Pager.svelte';
	import type { MenuItem } from './menu';
	import {
		commandItems,
		commandsOn as hostCommandsOn,
		pickedOn as hostPickedOn,
		rowMenuItems,
		runClick,
		runKey,
		type RowEdit
	} from './table/row-commands';
	import {
		browseKey,
		cursorMove,
		type CursorLayout
	} from './table/cursor-keys';
	import RenameField from './table/RenameField.svelte';
	import { RowSelection } from './table/selection.svelte';
	import SelectionActions from './table/SelectionActions.svelte';
	import SelectionCount from './table/SelectionCount.svelte';
	import { tooltip } from './tooltip.svelte.ts';
	import { arrowsBetweenButtons, oneStopInTiles, tileKey } from './tab-keys';
	import SelectItemsButton from './table/SelectItemsButton.svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Primitive from './Primitive.svelte';
	import TableModes from './table/TableModes.svelte';
	import { imageOf } from './tile-image';
	import TileThumb from './TileThumb.svelte';
	import TileGlyph from './TileGlyph.svelte';
	import { valueName } from '@arbitrary-ui/core/infer/values';
	import { own as ownEntry } from '@arbitrary-ui/core/infer/record';

	let {
		items,
		path,
		fieldOptions,
		ontable
	}: {
		items: Record<string, unknown>[];
		path: Path;
		fieldOptions: FieldOptions | undefined;
		/** Shows the items as a table, or as its cards; unset, the tiles offer neither. */
		ontable?: (cards: boolean) => void;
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
		archive: IconArchive,
		'book-open': IconBookOpen,
		'file-plus': IconFilePlus,
		'folder-plus': IconFolderPlus,
		clipboard: IconClipboard,
		settings: IconSlidersHorizontal,
		sparkles: IconSparkles,
		alert: IconCircleAlert,
		lock: IconLock
	};

	/** Sets how big the tiles are, as the `tileSize` option says; medium unset. */
	const size = $derived(fieldOptions?.tileSize ?? 'medium');

	/** Lists every field the rows have, in the order they first appear. */
	const keys = $derived([...new Set(items.flatMap((r) => Object.keys(r)))]);
	/** Picks the field that names each tile: the `title` option's, else the one that best reads as a name. */
	const titleKey = $derived.by(() => {
		if (fieldOptions?.title && keys.includes(fieldOptions.title))
			return fieldOptions.title;
		let best = keys.find((k) => typeof items[0]?.[k] === 'string');
		let rank = 0;
		for (const k of keys)
			if (titleRank(k) > rank) [best, rank] = [k, titleRank(k)];
		return best;
	});
	/** Holds each field's options, the ones a table's column would get. */
	const columnOptions = $derived(
		new Map(keys.map((k) => [k, optionsAt(s, [...path, EACH, k])]))
	);

	/** Names the icon a column's `icons` option gives one of the row's values; a file's, else. */
	function iconOf(row: Record<string, unknown>) {
		for (const k of keys) {
			// The badge's icon marks the tile; it doesn't stand for it.
			if (k === fieldOptions?.badge) continue;
			const name = ownEntry(
				columnOptions.get(k)?.icons ?? {},
				String(ownEntry(row, k))
			);
			if (name) return name;
		}
		return 'file' as const;
	}

	/**
	 * Finds the badge a row's tile wears (the `badge` option's field, where the row has a value there):
	 * the icon that field's `icons` option gives the value, and what its `values` option calls it.
	 */
	function badgeOf(row: Record<string, unknown>) {
		const k = fieldOptions?.badge;
		const raw = k === undefined ? undefined : row[k];
		// A word or number marks it; anything else (a structure) is no badge.
		if ((typeof raw !== 'string' && typeof raw !== 'number') || raw === '')
			return undefined;
		const v = String(raw);
		const own = columnOptions.get(k!);
		const name = ownEntry(own?.icons ?? {}, v);
		return {
			Icon: name ? ICONS[name] : IconCircleAlert,
			text: valueName(raw, own) ?? v
		};
	}

	/** Holds a tile's name turned into a field by a host's command (a file renamed in place). */
	let editing = $state.raw<{ i: number; edit: RowEdit }>();
	/** Opens a host's edit on the tile `i`. */
	const editOn = (i: number) => (edit: RowEdit) => (editing = { i, edit });

	/** Lists the host's commands on the tile at `i`. */
	const commandsOn = (i: number) => hostCommandsOn(s.rowCommands, path, i);

	/** Holds the tiles as rows, keyed by their place, for the selection the table has too. */
	const rows = $derived(items.map((cells, key): Row => ({ key, cells })));
	/** Holds the rows that can be picked and stepped through: the items, not the host's actions. */
	const itemRows = $derived(rows.filter((r) => !isAction(r.cells)));
	const count = countFormatter();
	/** Holds the pages: a big list draws one page of tiles, as a table draws one page of rows. */
	const paged = new Paged({
		fieldOptions: () => fieldOptions,
		defaultSize: () => s.paging?.pageSize ?? 100,
		count: () => items.length,
		format: count
	});
	/** Tells whether a row is one of the host's actions, not an item (RenderSettings.actionTiles). */
	const isAction = (row: Record<string, unknown>) =>
		s.actionTiles?.(row) ?? false;
	/** Holds the tiles of the page shown, each with its place among every tile. */
	const shown = $derived(
		paged.slice(items).map((row, j) => ({ row, i: paged.start + j }))
	);
	/** Holds the page's items: what the grid shows, and what can be picked. */
	const itemTiles = $derived(shown.filter((t) => !isAction(t.row)));
	/** Holds the host's action tiles, on every page: a line of their own after the items. */
	const actions = $derived(
		items.map((row, i) => ({ row, i })).filter((t) => isAction(t.row))
	);
	/** Holds where the page controls go: where the `pager` option says, else the reader's setting. `none` is a table's: tiles page anyway. */
	const pagerAt = $derived(
		[fieldOptions?.pager, s.paging?.controls].find((p) => p && p !== 'none')
			?? 'both'
	);
	let grid = $state<HTMLUListElement>();
	const sel = new RowSelection({
		rows: () => itemRows,
		lineOf: (key) => (typeof key === 'number' ? key : undefined),
		pageSize: () => paged.size,
		showLine: (line) => (paged.page = Math.floor(line / paged.size)),
		box: () => grid
	});
	/** Shows another page from its first tile. */
	function toPage(p: number) {
		paged.page = p;
		grid?.scrollIntoView({ block: 'nearest' });
	}
	/** Says whether tiles can be picked: only where the host can do something with them. */
	const picking = $derived(!!s.pickedCommands);
	/** Lists the host's commands on the picked tiles. */
	const pickedOn = (picked: readonly Row[]) =>
		hostPickedOn(s.pickedCommands, path, picked);
	/** Counts the tiles on a line of a grid (the items' unless told), for Up and Down to step a line. */
	function perLine(of = grid) {
		const tiles = of ? [...of.children] : [];
		const top = (tiles[0] as HTMLElement | undefined)?.offsetTop;
		const n = tiles.findIndex((t) => (t as HTMLElement).offsetTop !== top);
		return n < 0 ? tiles.length || 1 : n;
	}
	/** Lays the tiles out for the cursor's keys: Left and Right a tile, Up and Down a line, Home and End. */
	const tiles = (): CursorLayout => ({
		perLine: perLine(),
		sideways: true,
		pages: false
	});
	/** Marks that the grid itself has focus, not picking: its arrows move a cursor tile. */
	let browsing = $state(false);
	/** Tells whether a tile is the cursor's: while picking, or while the grid has focus. */
	const cursorOn = $derived(sel.on || browsing);
	/** Moves and picks by key while picking, as the table does; arrows step a tile, Up and Down a line. */
	function onGridKey(e: KeyboardEvent) {
		if ((e.target as Element).closest('input, select, textarea')) return;
		// Not picking: from a tile's link, the arrows move between the links; on the grid itself, a
		// cursor tile, picking nothing.
		if (!sel.on) {
			if (e.target !== grid) {
				if (grid) tileKey(e, grid, perLine());
				return;
			}
			if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
			if (browseKey(e, tiles(), sel)) e.preventDefault();
			// The host's keys on the cursor's tile (Enter opens it).
			else if (sel.activeRow) {
				const i = Number(sel.activeRow.key);
				runKey(e, commandsOn(i), editOn(i));
			}
			return;
		}
		// Picking, the arrows step along the tiles; the selection reads the rest (Shift+Home, Space).
		const move = cursorMove(e, tiles());
		if (move && 'step' in move) sel.step(move.step, e.shiftKey);
		else if (!sel.handleKey(e)) {
			// The host's keys: on the picked tiles together, else on the active one.
			if (sel.rows.length) runKey(e, pickedOn(sel.rows));
			else if (sel.activeRow) {
				const i = Number(sel.activeRow.key);
				runKey(e, commandsOn(i), editOn(i));
			}
			return;
		}
		e.preventDefault();
	}

	/** Names the tiles' ids, unique on the page, for the grid to name the active one. */
	const tileId = $props.id();

	let menu = $state<{ x: number; y: number; items: MenuItem[] }>();
	function openMenu(e: MouseEvent, i: number) {
		const items = rowMenuItems(String(i), sel.rows, pickedOn, () =>
			commandItems(commandsOn(i), editOn(i))
		);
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
	{#if picking || s.tableTools || ontable}
		<!-- Picking tiles to act on them together, as a table picks its rows; the host's layout buttons beside,
		     or the ways to show the items, as the table's toolbar has them. -->
		<div
			class="au-selection pick-bar"
			{@attach arrowsBetweenButtons}
		>
			{#if s.tableTools}{@render s.tableTools()}{:else if ontable}
				<TableModes
					mode="tiles"
					withTiles
					withCode={false}
					onmode={(m) => ontable(m === 'cards')}
				/>
			{/if}
			<!-- As a table's: the same icon, where it sits there. -->
			{#if picking}<SelectItemsButton {sel} />{/if}
			{#if picking && sel.on}
				<SelectionCount
					selected={sel.rows.length}
					total={itemRows.length}
				/>
				<SelectionActions
					{sel}
					commands={pickedOn(sel.rows)}
				/>
			{/if}
		</div>
	{/if}
	{#if paged.count > 1 && pagerAt !== 'bottom'}{@render pager()}{/if}
	<!-- While picking, the grid has the keyboard (arrows, Space) and names the tile they reached. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ul
		class="grid {size}"
		bind:this={grid}
		role={cursorOn ? 'listbox' : undefined}
		aria-multiselectable={sel.on || undefined}
		aria-label={sel.on ? t('table.selectItems') : viewLabel(s, path)}
		aria-activedescendant={cursorOn && sel.activeRow
			? `${tileId}-${sel.activeRow.key}`
			: undefined}
		tabindex={0}
		onfocus={(e) => {
			if (e.target === grid) browsing = true;
		}}
		onblur={() => (browsing = false)}
		onkeydown={onGridKey}
		{@attach oneStopInTiles}
	>
		{#each itemTiles as { row, i } (i)}
			{@render tile(row, i, false)}
		{/each}
	</ul>
	<!-- What the host offers beside the items (Open folder…): a line of its own, never picked. -->
	{#if actions.length}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul
			class="grid actions {size}"
			onkeydown={(e) => tileKey(e, e.currentTarget, perLine(e.currentTarget))}
			{@attach oneStopInTiles}
		>
			{#each actions as { row, i } (i)}
				{@render tile(row, i, true)}
			{/each}
		</ul>
	{/if}
	{#if paged.count > 1 && pagerAt !== 'top'}{@render pager()}{/if}
</div>

{#snippet tile(row: Record<string, unknown>, i: number, action: boolean)}
	{const image = $derived(imageOf(row, keys))}
	{const iconName = $derived(iconOf(row))}
	{const badge = $derived(badgeOf(row))}
	<!-- The keys and clicks come from the tile's link, which takes the focus; while picking, from the grid. -->
	<li
		class={[
			'au-tile tile',
			{
				'au-selected': !action && sel.on && sel.selected.has(i),
				'au-active': !action && cursorOn && sel.active === i
			}
		]}
		data-row={i}
		id={!action && cursorOn ? `${tileId}-${i}` : undefined}
		role={!action && cursorOn ? 'option' : undefined}
		aria-selected={!action && sel.on ? sel.selected.has(i) : undefined}
		oncontextmenu={(e) => openMenu(e, i)}
		onmousedown={(e) => sel.holdText(e)}
		onclickcapture={(e) => {
			// The rename field takes its own clicks.
			if ((e.target as Element).closest('.rename')) return;
			if (!sel.on || action) return void runClick(e, commandsOn(i), editOn(i));
			// While picking, a click picks the tile (Shift: up to it) rather than opening it.
			e.preventDefault();
			e.stopPropagation();
			sel.clickCheckbox(e, rows[i]);
			sel.focus();
		}}
		onauxclickcapture={(e) => {
			if ((e.target as Element).closest('.rename')) return;
			if (!sel.on || action) runClick(e, commandsOn(i), editOn(i));
		}}
		onkeydown={(e) => runKey(e, commandsOn(i), editOn(i))}
	>
		{#if sel.on && !action}
			<input
				type="checkbox"
				class="pick checkbox"
				tabindex="-1"
				aria-hidden="true"
				checked={sel.selected.has(i)}
			/>
		{/if}
		<div class="glyph">
			{#snippet icon()}
				<TileGlyph
					name={iconName}
					class="icon"
				/>
			{/snippet}
			{#if image}
				<TileThumb
					source={image}
					fallback={icon}
				/>
			{:else}
				{@render icon()}
			{/if}
			{#if badge}
				<span
					class="tile-mark"
					role="img"
					aria-label={badge.text}
					{@attach tooltip(() => badge.text)}
				>
					<badge.Icon
						class="tile-mark-icon"
						aria-hidden="true"
					/>
				</span>
			{/if}
		</div>
		{#if titleKey}
			<div class="name">
				{#if editing?.i === i && editing.edit.column === titleKey}
					{const edit = $derived(editing.edit)}
					<RenameField
						{edit}
						ondone={() => (editing = undefined)}
					/>
				{:else}
					<Primitive
						key={titleKey}
						value={row[titleKey]}
						parent={row}
						path={[...path, i, titleKey]}
						fieldOptions={columnOptions.get(titleKey)}
						clamp
					/>
				{/if}
			</div>
		{/if}
	</li>
{/snippet}

{#snippet pager()}
	<div class="pager-row">
		<Pager
			current={paged.current}
			pageCount={paged.count}
			rangeText={paged.rangeText}
			lineCount={items.length}
			pageSizes={paged.sizes}
			bind:pageSize={paged.size}
			selecting={sel.on}
			canJump={itemRows.length > 0}
			onpage={toPage}
			onjump={(key) => {
				sel.jump(key);
				sel.focus();
			}}
		/>
	</div>
{/snippet}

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
			position: relative;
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
			/* The name's link covers the whole tile: a click on the image opens it too. */
			& .name :global(a)::after {
				content: '';
				position: absolute;
				inset: 0;
				border-radius: inherit;
			}
			&:has(.name :global(a)) {
				cursor: pointer;
			}
			&:has(.name :global(a:focus-visible)) {
				outline: 2px solid var(--color-accent-solid);
				outline-offset: -2px;
			}
		}
		.glyph {
			position: relative;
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
		/* What the tile is marked with (a folder that isn't there): just past its icon's top corner however wide the tile, over the name's link so it can be hovered. */
		.tile-mark {
			position: absolute;
			z-index: 1;
			top: 0;
			left: 100%;
			display: flex;
			color: var(--color-warn);
			& :global(.tile-mark-icon) {
				width: 1rem;
				height: 1rem;
			}
		}
		.grid.large .tile-mark :global(.tile-mark-icon) {
			width: 1.25rem;
			height: 1.25rem;
		}
		/* Small tiles have little room beside their icon. */
		.grid.small .tile-mark :global(.tile-mark-icon) {
			width: 0.75rem;
			height: 0.75rem;
		}
		.name {
			max-width: 100%;
			overflow-wrap: anywhere;
			font-size: var(--text-sm);
		}
		/* Picking tiles: the bar over them, a box on each, picked tiles washed, the keyboard's outlined, as a table's rows. */
		.pager-row {
			margin-block: 0.5rem;
		}
		/* Spaced as a table's toolbar, so a host's buttons stay put between the two. */
		.pick-bar {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem;
			margin-bottom: 0.5rem;
			font-size: var(--text-sm);
		}
		.grid:focus-visible {
			outline: 2px solid var(--color-accent-solid);
			outline-offset: 2px;
		}
		.pick {
			position: absolute;
			top: 0.375rem;
			left: 0.375rem;
			pointer-events: none;
		}
		.tile.au-selected {
			background-color: color-mix(
				in oklab,
				var(--color-accent) 12%,
				transparent
			);
		}
		.tile.au-active {
			box-shadow: inset 0 0 0 1px var(--color-accent-solid);
		}
	}
</style>
