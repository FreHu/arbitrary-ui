<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import { whenCut } from '../tooltip.svelte.ts';
	import { composing, plainKey } from '../typing';
	import IconEllipsis from '~icons/lucide/ellipsis';
	import BoxHandle from './BoxHandle.svelte';
	import { elbowPath } from './edge-path';
	import LinkedFileLine from './LinkedFileLine.svelte';
	import {
		expands,
		type FileNode,
		type LinkedFilesModel,
		type LinkedPlace
	} from './linked-files.svelte.ts';
	import { layOutLinked, rowTop, TOP, type LinkedBox } from './linked-layout';
	import { noteOf, toldOf } from './linked-text';
	import Minimap from './Minimap.svelte';
	import { PanZoom } from './pan-zoom.svelte.ts';
	import {
		BOX_WIDTH,
		HEADER_HEIGHT,
		ROW_HEIGHT,
		ROWS_SHOWN
	} from './structure-layout';
	import ZoomBar from './ZoomBar.svelte';

	/**
	 * Draws a markdown document as a box of the files it shows and links to, and each linked document opened from it as
	 * a box of its own, a line between: to look around in. What is open is the list's too (LinkedFilesModel).
	 */
	let {
		model,
		name,
		format,
		matches,
		current,
		modes,
		onmenu
	}: {
		model: LinkedFilesModel;
		/** Holds the name of the document shown. */
		name: string;
		/** Writes a count. */
		format: (n: number) => string;
		/** Tells whether the search matches the name of the file at the place `id`. */
		matches: (id: string, name: string) => boolean;
		/** Holds the id of the file of the match in view. */
		current?: string;
		/** Shows the buttons that pick how the files show, beside the zoom's. */
		modes: Snippet;
		/** Opens the menu of a box's document under `button`; `node` unset, of the one shown. */
		onmenu: (button: HTMLElement, node?: FileNode) => void;
	} = $props();

	const boxes = $derived(layOutLinked(model));
	const width = $derived(Math.max(...boxes.map((b) => b.x + BOX_WIDTH)));
	const height = $derived(Math.max(...boxes.map((b) => b.y + b.height)));
	const view = new PanZoom(() => ({ width, height }));
	// Fits it to the pane as a document shows, and as the pane changes until the reader has moved it.
	$effect(() => {
		void [name, view.paneWidth, view.paneHeight];
		requestAnimationFrame(() => {
			if (!view.moved) view.fit();
		});
	});
	/** Tells where the drawing is moved to, where the reader moved it. */
	export const place = (): LinkedPlace['drawing'] =>
		view.moved ? { scale: view.scale, dx: view.dx, dy: view.dy } : undefined;
	/** Moves the drawing where `place` found it. */
	export function restore(at: NonNullable<LinkedPlace['drawing']>) {
		view.moved = true;
		Object.assign(view, at);
	}

	/** Holds the row the keyboard is at, by its file's place. */
	let selected = $state<string>();
	const uid = $props.id();
	/** Finds the box and row that list the file at the place `id`. */
	function rowOf(id: string | undefined) {
		if (id === undefined) return undefined;
		for (const box of boxes) {
			const row = box.rows.findIndex((n) => n.id === id);
			if (row >= 0) return { box, row, node: box.rows[row] };
		}
		return undefined;
	}
	const at = $derived(rowOf(selected));
	function select(box: LinkedBox | undefined, row: number) {
		const node = box?.rows[row];
		if (!node) return;
		selected = node.id;
		view.reveal(box.x, box.y + rowTop(row), BOX_WIDTH, ROW_HEIGHT);
	}
	const childOf = (id: string) => boxes.find((b) => b.node?.id === id);

	/** Opens or closes a document, its row kept where it is. */
	async function toggle(node: FileNode) {
		await hold(node.id, model.toggle(node));
		const box = childOf(node.id);
		if (box) view.reveal(box.x, box.y, BOX_WIDTH, HEADER_HEIGHT);
	}
	/** Keeps the row of the file at the place `id` where it is on the screen while `work` opens or closes documents. */
	export async function hold(id: string, work: Promise<unknown>) {
		const before = rowOf(id);
		let last = before && {
			x: before.box.x,
			y: before.box.y + rowTop(before.row)
		};
		const keep = async () => {
			await tick();
			const now = rowOf(id);
			if (!last || !now) return;
			const at = { x: now.box.x, y: now.box.y + rowTop(now.row) };
			view.moved = true;
			view.dx -= (at.x - last.x) * view.scale;
			view.dy -= (at.y - last.y) * view.scale;
			last = at;
		};
		// As it opens, and again as its files come.
		await keep();
		await work;
		await keep();
	}
	/** Fits the whole drawing to the pane, as after everything in it opened. */
	export async function fit() {
		await tick();
		view.moved = false;
		view.fit();
	}
	// The match in view comes to the middle.
	$effect(() => {
		const id = current;
		untrack(() => {
			const found = rowOf(id);
			if (!found) return;
			const { box, row } = found;
			view.centerOn(box.x + BOX_WIDTH / 2, box.y + rowTop(row));
		});
	});

	function onpointerdown(e: PointerEvent) {
		if (e.button !== 0) return;
		const target = e.target as Element;
		selected = target.closest<HTMLElement>('[data-place]:not(.head)')?.dataset
			.place;
		// A press there is the button's or the link's own, not the start of a drag.
		if (!target.closest('button, a')) view.grab(e);
	}
	/**
	 * Moves through a box with Up and Down, along a line with Right, opening the document first, and back with Left.
	 * Space opens or closes a document, and Enter opens the file, as a click on its name.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (!plainKey(e) || composing(e)) return;
		const keys: Record<string, (() => void) | undefined> = at
			? {
					ArrowUp: () => select(at.box, Math.max(0, at.row - 1)),
					ArrowDown: () =>
						select(at.box, Math.min(at.box.rows.length - 1, at.row + 1)),
					Home: () => select(at.box, 0),
					End: () => select(at.box, at.box.rows.length - 1),
					ArrowRight() {
						if (at.node.read) select(childOf(at.node.id), 0);
						else if (at.node.opens) inBackground(toggle(at.node));
					},
					ArrowLeft() {
						const { from } = at.box;
						if (from) select(boxes[from.box], from.row);
					},
					' ': () => inBackground(toggle(at.node)),
					Enter: () => linkAt(at.node.id)?.click(),
					Escape: () => (selected = undefined)
				}
			: {
					ArrowDown: () => select(boxes[0], 0),
					ArrowRight: () => select(boxes[0], 0)
				};
		const act = keys[e.key];
		if (!act) return;
		e.preventDefault();
		e.stopPropagation();
		act();
	}
	const linkAt = (id: string) =>
		view.pane?.querySelector<HTMLAnchorElement>(
			`.row[data-place="${CSS.escape(id)}"] a`
		);

	/** Gives the middle of a box's row as it is drawn, below the box's own border and the row's. */
	const rowMiddle = (row: number) => rowTop(row) + ROW_HEIGHT / 2 + 1.5;
	function line(box: LinkedBox): string {
		const from = boxes[box.from!.box];
		return elbowPath(
			{
				x: from.x + BOX_WIDTH,
				y: from.y + rowMiddle(box.from!.row)
			},
			{ x: box.x, y: box.y + (box.below ? 0 : HEADER_HEIGHT / 2) },
			box.below
		);
	}
</script>

<div class="au-linked-diagram diagram">
	<!-- The drawing takes the keyboard as a whole, its selected row its active descendant: an application, which Svelte
	     doesn't count as interactive. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		bind:this={view.pane}
		bind:clientWidth={view.paneWidth}
		bind:clientHeight={view.paneHeight}
		class="pane"
		role="application"
		tabindex="0"
		aria-label={t('linked.drawing')}
		aria-activedescendant={at && `${uid}-${at.box.id}-${at.row}`}
		{onkeydown}
		onwheel={(e) => view.wheel(e)}
		{onpointerdown}
		onpointermove={(e) => view.follow(e)}
		onpointerup={view.release}
	>
		<div
			class="drawing"
			style:transform="translate({view.dx}px, {view.dy}px) scale({view.scale})"
			style:width="{width}px"
			style:height="{height}px"
		>
			<svg
				class="lines"
				{width}
				{height}
				aria-hidden="true"
			>
				{#each boxes as box (box.id)}
					{#if box.from}<path d={line(box)} />{/if}
				{/each}
			</svg>
			{#each boxes as box (box.node?.id ?? TOP)}
				<div
					class="au-linked-box box"
					style:left="{box.x}px"
					style:top="{box.y}px"
					style:width="{BOX_WIDTH}px"
					style:height="{box.height}px"
				>
					<div
						class="head"
						data-place={box.node?.id}
						style:height="{HEADER_HEIGHT}px"
					>
						<span
							class="name"
							{@attach whenCut()}
						>
							{box.node?.file.name ?? name}
						</span>
						<span
							class="name folder"
							{@attach whenCut()}
						>
							{box.node?.file.folder}
						</span>
						{#if box.node || box.rows.some(expands)}
							<button
								class="menu"
								tabindex="-1"
								aria-haspopup="menu"
								aria-label={t('linked.menu', {
									file: box.node?.file.name ?? name
								})}
								onclick={(e) => onmenu(e.currentTarget, box.node)}
							>
								<IconEllipsis aria-hidden="true" />
							</button>
						{/if}
					</div>
					{#each box.rows as node, r (node.id)}
						{const { file } = $derived(node)}
						<div
							class={[
								'row',
								{
									match: matches(node.id, file.name),
									current: node.id === current,
									selected: node.id === selected
								}
							]}
							role="group"
							aria-label={[file.name, toldOf(node, format, false)]
								.filter(Boolean)
								.join(', ')}
							id="{uid}-{box.id}-{r}"
							data-place={node.id}
							style:height="{ROW_HEIGHT}px"
						>
							<LinkedFileLine
								{node}
								{format}
								grouped={false}
							/>
						</div>
					{/each}
					{#if !box.rows.length}
						<div
							class="row note"
							style:height="{ROW_HEIGHT}px"
						>
							{box.note ? noteOf(box.note) : t('linked.none')}
						</div>
					{/if}
					{#if box.hidden}
						<button
							class="link row"
							tabindex="-1"
							style:height="{ROW_HEIGHT}px"
							onclick={() => {
								const id = box.node?.id ?? TOP;
								model.more.set(id, (model.more.get(id) ?? 0) + ROWS_SHOWN);
							}}
						>
							{t('value.showMoreOf', {
								step: format(Math.min(ROWS_SHOWN, box.hidden)),
								n: format(box.hidden)
							})}
						</button>
					{/if}
				</div>
			{/each}
			{#each boxes as box (box.node?.id ?? TOP)}
				{#each box.rows as node, r (node.id)}
					{#if node.opens}
						<BoxHandle
							x={box.x + BOX_WIDTH}
							y={box.y + rowMiddle(r)}
							closed={!node.read}
							label={t('linked.open', { file: node.file.name })}
							place={node.id}
							onclick={() => inBackground(toggle(node))}
						/>
					{/if}
				{/each}
			{/each}
		</div>
	</div>
	{#if boxes.length > 1 && view.overflowing}
		<Minimap
			{view}
			{width}
			{height}
		>
			{#snippet children(scale)}
				{#each boxes as box (box.id)}
					<rect
						x={box.x * scale}
						y={box.y * scale}
						width={BOX_WIDTH * scale}
						height={Math.max(1, box.height * scale)}
						class="spot"
					/>
				{/each}
			{/snippet}
		</Minimap>
	{/if}
	<ZoomBar
		{view}
		before={modes}
	/>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.diagram {
			position: relative;
			height: 100%;
			overflow: hidden;
			user-select: none;
		}
		.pane {
			position: absolute;
			inset: 0;
			cursor: grab;
			touch-action: none;
			&:active {
				cursor: grabbing;
			}
			/* Its own ring only while no row shows where the keyboard is. */
			&:focus-visible:not(:has(.selected)) {
				outline: 2px solid var(--color-accent);
				outline-offset: -2px;
			}
		}
		.drawing {
			position: absolute;
			inset: 0 auto auto 0;
			transform-origin: top left;
		}
		.lines {
			position: absolute;
			inset: 0;
			overflow: visible;
			pointer-events: none;
			fill: none;
			stroke: var(--color-line-strong);
			stroke-width: 1.5;
		}
		.box {
			position: absolute;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			box-shadow: var(--shadow-sm);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.head,
		.row {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding-inline: 0.75rem;
		}
		.head {
			border-radius: var(--radius-md) var(--radius-md) 0 0;
			background-color: var(--color-subtle);
			font-weight: 600;
		}
		.row {
			position: relative;
			width: 100%;
			border-top: 1px solid var(--color-line-faint);
			&.match {
				box-shadow: inset 3px 0 0 var(--color-accent-solid);
			}
			&.current {
				background-color: var(--color-accent-soft);
				box-shadow: inset 0 0 0 2px var(--color-accent-solid);
			}
			&.selected {
				outline: 2px solid var(--color-accent);
				outline-offset: -2px;
			}
		}
		.name {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.folder {
			flex: 1 1 0%;
			font-weight: 400;
		}
		.folder,
		.note {
			font-size: var(--text-xs);
			color: var(--color-muted);
		}
		.menu {
			flex: none;
			margin-left: auto;
			display: grid;
			place-items: center;
			width: 1.5rem;
			height: 1.5rem;
			margin-right: -0.25rem;
			border-radius: var(--radius-sm);
			color: var(--color-muted);
			& > :global(svg) {
				width: 1rem;
				height: 1rem;
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
		}
		.spot {
			fill: var(--color-line-strong);
		}
	}
</style>
