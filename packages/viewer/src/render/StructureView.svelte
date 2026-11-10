<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { structureOf, type Field } from '@arbitrary-ui/core/infer/structure';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconMaximize from '~icons/lucide/maximize';
	import IconMinus from '~icons/lucide/minus';
	import IconPlus from '~icons/lucide/plus';
	import {
		BOX_WIDTH,
		HEADER_HEIGHT,
		ROW_HEIGHT,
		firstShapes,
		layOut,
		type Box,
		type Shape
	} from './structure-layout';

	/**
	 * The document's structure as boxes: one per kind of object, a list's items merged into one,
	 * each field with what its values look like. Its size follows how complex the document is, not
	 * how big, so a file of 100,000 rows draws as a handful of boxes.
	 */
	let { value }: { value: unknown } = $props();

	const structure = $derived(structureOf(value));
	/** The shapes drawn as boxes: the first levels, then what the reader opens. */
	const drawn = new SvelteSet<Shape>();
	/** Boxes opened to show every row. */
	const allRows = new SvelteSet<Shape>();
	$effect.pre(() => {
		const s = structure;
		untrack(() => {
			drawn.clear();
			allRows.clear();
			for (const shape of firstShapes(s)) drawn.add(shape);
		});
	});
	const boxes = $derived(layOut(structure, drawn, allRows));

	const number = new Intl.NumberFormat();
	const percent = new Intl.NumberFormat(undefined, { style: 'percent' });
	const n = (x: number) => number.format(x);

	/** What a box is, after its key: `object`, `100,000 items`, `map · 1,042 keys`. */
	function headline(box: Box): string {
		const s = box.shape;
		if (s.kind === 'list')
			return t('structure.items', { count: s.items, n: n(s.items) });
		if (s.kind === 'map')
			return t('structure.mapKeys', { count: s.keys, n: n(s.keys) });
		return s.count > 1
			? t('structure.objects', { count: s.count, n: n(s.count) })
			: t('structure.object');
	}

	/** What a field's values look like: its types, and a range or a few values. */
	function summary(f: Field): string {
		const v = f.values;
		const parts: string[] = [];
		if (f.object)
			parts.push(
				t('structure.fields', {
					count: f.object.fields.size,
					n: n(f.object.fields.size)
				})
			);
		if (f.list)
			parts.push(
				t('structure.items', { count: f.list.items, n: n(f.list.items) })
			);
		if (f.map)
			parts.push(
				t('structure.mapKeys', { count: f.map.keys, n: n(f.map.keys) })
			);
		const few = v.top && v.top.size <= 5 ? [...v.top.keys()] : undefined;
		if (v.string) {
			if (v.dates) parts.push(t('structure.dates'));
			else if (few && v.number === 0 && v.boolean === 0)
				parts.push(few.join(' · '));
			else
				parts.push(
					v.minLength === v.maxLength
						? t('structure.textOf', {
								count: v.minLength!,
								n: n(v.minLength!)
							})
						: t('structure.text', {
								min: n(v.minLength!),
								max: n(v.maxLength!)
							})
				);
		}
		if (v.number)
			parts.push(
				v.min === v.max
					? n(v.min!)
					: t('structure.range', { min: n(v.min!), max: n(v.max!) })
			);
		if (v.boolean) parts.push(t('structure.booleans'));
		if (v.null) parts.push('null');
		// Only where some values repeat: "6 different" of 6 says nothing.
		if (v.top && !few && v.top.size < v.string + v.number)
			parts.push(
				t('structure.distinct', { count: v.top.size, n: n(v.top.size) })
			);
		return parts.join(' · ');
	}

	/** The share of the box's objects holding a field, where not all do. */
	function fill(f: Field, over: number) {
		if (f.count >= over) return undefined;
		// A rare field isn't 0%.
		return f.count / over < 0.01
			? `<${percent.format(0.01)}`
			: percent.format(f.count / over);
	}

	// Pan and zoom: the drawing is moved and scaled as a whole.
	let pane = $state<HTMLElement>();
	let scale = $state(1);
	let dx = $state(16);
	let dy = $state(16);
	const width = $derived(Math.max(0, ...boxes.map((b) => b.x + BOX_WIDTH)));
	const height = $derived(Math.max(0, ...boxes.map((b) => b.y + b.height)));

	/** Smaller than this, a box's text can't be read: the drawing then starts at the top box. */
	const MIN_FIT = 0.6;
	/**
	 * The whole drawing in the pane, where it fits at a size that can be read; else at the
	 * smallest such size, the top box at the left, in the middle.
	 */
	function fit() {
		if (!pane || !width) return;
		const r = pane.getBoundingClientRect();
		const whole = Math.min(1, (r.width - 32) / width, (r.height - 32) / height);
		scale = Math.max(MIN_FIT, whole);
		if (whole >= MIN_FIT) {
			dx = (r.width - width * scale) / 2;
			dy = Math.max(16, (r.height - height * scale) / 2);
			return;
		}
		const top = boxes[0];
		dx = 16;
		dy = r.height / 2 - (top.y + top.height / 2) * scale;
	}
	// Fitted to the pane when a document is shown.
	$effect(() => {
		void structure;
		requestAnimationFrame(fit);
	});

	function zoomAt(factor: number, x: number, y: number) {
		const next = Math.min(3, Math.max(0.1, scale * factor));
		dx = x - ((x - dx) * next) / scale;
		dy = y - ((y - dy) * next) / scale;
		scale = next;
	}
	function onwheel(e: WheelEvent) {
		e.preventDefault();
		const r = pane!.getBoundingClientRect();
		zoomAt(Math.exp(-e.deltaY / 500), e.clientX - r.left, e.clientY - r.top);
	}
	let drag: { x: number; y: number } | undefined;
	function onpointerdown(e: PointerEvent) {
		if ((e.target as Element).closest('button')) return;
		drag = { x: e.clientX - dx, y: e.clientY - dy };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	function onpointermove(e: PointerEvent) {
		if (!drag) return;
		dx = e.clientX - drag.x;
		dy = e.clientY - drag.y;
	}
	const center = (factor: number) => {
		const r = pane!.getBoundingClientRect();
		zoomAt(factor, r.width / 2, r.height / 2);
	};

	/** The box just brought into view, flashed. */
	let flashed = $state<number>();
	/** Moves the drawing so `box` is in the middle of the pane, and flashes it. */
	function show(box: Box) {
		const r = pane!.getBoundingClientRect();
		dx = r.width / 2 - (box.x + BOX_WIDTH / 2) * scale;
		dy = r.height / 2 - (box.y + box.height / 2) * scale;
		flashed = undefined;
		requestAnimationFrame(() => (flashed = box.id));
	}

	/** A line from a row's right edge to the child box's header, curved. */
	function edge(child: Box): string {
		const parent = boxes[child.from!.box];
		const x1 = parent.x + BOX_WIDTH;
		const y1 =
			parent.y + HEADER_HEIGHT + child.from!.row * ROW_HEIGHT + ROW_HEIGHT / 2;
		const x2 = child.x;
		const y2 = child.y + HEADER_HEIGHT / 2;
		const mid = (x1 + x2) / 2;
		return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
	}
</script>

<div
	class="au-structure relative h-full min-h-0 overflow-hidden bg-canvas select-none"
>
	<div
		bind:this={pane}
		class="absolute inset-0 cursor-grab active:cursor-grabbing"
		role="presentation"
		{onwheel}
		{onpointerdown}
		{onpointermove}
		onpointerup={() => (drag = undefined)}
	>
		<div
			class="absolute top-0 left-0 origin-top-left"
			style:transform="translate({dx}px, {dy}px) scale({scale})"
			style:width="{width}px"
			style:height="{height}px"
		>
			<svg
				class="pointer-events-none absolute inset-0 overflow-visible"
				{width}
				{height}
				aria-hidden="true"
			>
				{#each boxes as box (box.id)}
					{#if box.from}
						<path
							d={edge(box)}
							class="fill-none stroke-line-strong"
							stroke-width="1.5"
						/>
					{/if}
				{/each}
			</svg>
			{#each boxes as box (box.id)}
				<div
					class="au-structure-box absolute overflow-hidden rounded-md border border-line bg-surface font-mono text-xs shadow-sm"
					class:au-structure-flash={flashed === box.id}
					style:left="{box.x}px"
					style:top="{box.y}px"
					style:width="{BOX_WIDTH}px"
					style:height="{box.height}px"
				>
					<div
						class="flex items-baseline gap-2 border-b border-line bg-subtle px-2"
						style:height="{HEADER_HEIGHT}px"
						style:line-height="{HEADER_HEIGHT}px"
					>
						<span
							class="truncate font-semibold text-accent-800 dark:text-accent-300"
						>
							{box.key ?? '$'}
						</span>
						<span class="ml-auto shrink-0 font-sans text-ink-soft">
							{headline(box)}
						</span>
					</div>
					{#each box.rows as row, r (r)}
						{@const share = fill(row.field, box.over)}
						<div
							class="flex items-baseline gap-2 px-2"
							style:height="{ROW_HEIGHT}px"
							style:line-height="{ROW_HEIGHT}px"
						>
							{#if row.key}
								<span class="shrink-0 text-ink">{row.key}</span>
							{/if}
							{#if row.back !== undefined}
								{@const target = boxes[row.back]}
								<!-- Recursion: points to the box it repeats, and brings it into view. -->
								<button
									class="min-w-0 truncate text-left text-accent hover:underline"
									title={summary(row.field)}
									onclick={() => show(target)}
								>
									{t('structure.sameAs', { name: target.key ?? '$' })}
								</button>
							{:else if row.closed || row.child !== undefined}
								{@const shape = row.closed ?? boxes[row.child!].shape}
								<!-- Draws the box it leads to, or puts it and what hangs from it away. -->
								<button
									class="min-w-0 truncate text-left text-accent hover:underline"
									aria-expanded={!row.closed}
									title={summary(row.field)}
									onclick={() =>
										row.closed ? drawn.add(shape) : drawn.delete(shape)}
								>
									{row.closed ? '▸' : '▾'}
									{summary(row.field)}
								</button>
							{:else}
								<span
									class="min-w-0 truncate text-ink-soft"
									title={summary(row.field)}
								>
									{summary(row.field)}
								</span>
							{/if}
							{#if share}
								<span
									class="ml-auto shrink-0 font-sans text-ink-soft tabular-nums"
								>
									{share}
								</span>
							{/if}
						</div>
					{/each}
					{#if box.hidden}
						<button
							class="w-full px-2 text-left font-sans text-accent hover:underline"
							style:height="{ROW_HEIGHT}px"
							onclick={() => allRows.add(box.shape)}
						>
							{t('structure.moreFields', {
								count: box.hidden,
								n: n(box.hidden)
							})}
						</button>
					{/if}
				</div>
			{/each}
		</div>
	</div>
	<div class="absolute right-2 bottom-2 flex gap-1">
		<button
			class="rounded-md border border-line bg-surface p-1.5 text-ink-soft hover:bg-subtle"
			aria-label={t('structure.zoomOut')}
			onclick={() => center(1 / 1.25)}
		>
			<IconMinus
				class="size-3.5"
				aria-hidden="true"
			/>
		</button>
		<button
			class="rounded-md border border-line bg-surface p-1.5 text-ink-soft hover:bg-subtle"
			aria-label={t('structure.zoomIn')}
			onclick={() => center(1.25)}
		>
			<IconPlus
				class="size-3.5"
				aria-hidden="true"
			/>
		</button>
		<button
			class="rounded-md border border-line bg-surface p-1.5 text-ink-soft hover:bg-subtle"
			aria-label={t('structure.fit')}
			title={t('structure.fit')}
			onclick={fit}
		>
			<IconMaximize
				class="size-3.5"
				aria-hidden="true"
			/>
		</button>
	</div>
</div>

<style>
	.au-structure-flash {
		animation: au-structure-flash 1.6s ease-out;
	}
	@keyframes au-structure-flash {
		from {
			box-shadow: 0 0 0 3px var(--color-accent-500);
		}
	}
</style>
