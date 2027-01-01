<script
	lang="ts"
	module
>
	/** Holds what makes the list one to pick from: a box before each file that can go along, and what to say of it. */
	export interface Picks {
		/** Gives the box of a file; `fixed`, it can't be changed here. Undefined for none. */
		boxOf: (node: FileNode) => { checked: boolean; fixed: boolean } | undefined;
		toggle: (node: FileNode) => void;
		/** Tells how many of the linked files are picked. */
		readonly all: 'all' | 'some' | 'none';
		toggleAll: () => void;
		/** Gives what stands at the end of a file's line. */
		sizeOf: (node: FileNode) => string | undefined;
		/** Gives what is said under a file. */
		saidOf: (node: FileNode) => readonly { text: string; warn: boolean }[];
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconGlobe from '~icons/lucide/globe';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { NamedFence } from '@arbitrary-ui/core/infer/markdown';
	import { clampIndex } from '../clamp';
	import { inBackground } from '../in-background';
	import { whenCut } from '../tooltip.svelte.ts';
	import { plainKey } from '../typing';
	import LinkedFileIcon from './LinkedFileIcon.svelte';
	import LinkedFileLine from './LinkedFileLine.svelte';
	import { noteOf } from './linked-text';
	import {
		linesOf,
		STEP,
		type FileNode,
		type Group,
		type LinkedFilesModel,
		type LinkedPage,
		type Line
	} from './linked-files.svelte.ts';

	/**
	 * Lists the files a markdown document shows and links to, missing ones first. A linked document opens in place,
	 * to list its own. Its keys are a file tree's: see onkeydown.
	 */
	let {
		model,
		web,
		fences,
		onjump,
		format,
		matches,
		current,
		first,
		picks
	}: {
		/** Limits what a group lists before "Show more". */
		first?: Partial<Record<Group, number>>;
		/** Makes it a list to pick files from, whose names are no links. */
		picks?: Picks;
		model: LinkedFilesModel;
		/** Lists the addresses of the web pages the document links to. */
		web: readonly LinkedPage[];
		/** Lists the document's fenced blocks that have a name. */
		fences: readonly NamedFence[];
		/** Shows a fenced block in the preview, by its path; unset where the host can't. */
		onjump?: (path: Path) => void;
		/** Writes a count. */
		format: (n: number) => string;
		/** Tells whether the search matches the name on the line `id`. */
		matches: (id: string, name: string) => boolean;
		/** Holds the id of the line of the match in view. */
		current?: string;
	} = $props();

	const lines = $derived(linesOf(model, web, fences, first));
	/** Lists the lines the keyboard goes to. */
	const stops = $derived(
		lines.filter((l) => l.kind !== 'heading' && l.kind !== 'note')
	);

	const uid = $props.id();
	/** Names what is said under a line, for a screen reader to read with it. */
	const saidId = (line: Line) => `${uid}-${lines.indexOf(line)}`;

	let root = $state<HTMLElement>();
	let active = $state<string>();
	const tabStop = $derived(
		stops.some((l) => l.id === active) ? active : stops[0]?.id
	);
	const lineEl = (id: string) =>
		root?.querySelector<HTMLElement>(`[data-line="${CSS.escape(id)}"]`);
	async function show(id: string, focus: boolean) {
		await tick();
		const el = lineEl(id);
		if (focus) el?.focus({ preventScroll: true });
		el?.scrollIntoView({ block: 'nearest' });
	}
	$effect(() => {
		if (current !== undefined) inBackground(show(current, false));
	});
	const go = (line: Line | undefined) => {
		if (!line) return;
		active = line.id;
		inBackground(show(line.id, true));
	};
	function onfocusin(e: FocusEvent) {
		const el = (e.target as Element).closest<HTMLElement>('[data-line]');
		if (el) active = el.dataset.line;
	}

	/** Tells whether a line is open; undefined for one that has nothing to open. */
	function opened(line: Line): boolean | undefined {
		if (line.kind === 'web') return line.opened;
		return line.kind === 'file' && line.node.opens
			? !!line.node.read
			: undefined;
	}
	function toggle(line: Line) {
		if (line.kind === 'web') model.webOpen = !model.webOpen;
		else if (line.kind === 'file') inBackground(model.toggle(line.node));
	}
	/** Shows more files of a group or a document, and keeps the keyboard at the first of them. */
	function showMore(line: Line & { kind: 'more' }) {
		const i = stops.indexOf(line);
		model.more.set(line.of, (model.more.get(line.of) ?? 0) + STEP);
		go(stops[i]);
	}

	const PAGE = 20;
	/**
	 * Reads keys as the outline does: Up and Down move, Right opens or steps in, Left closes or steps out, Home and End
	 * go to the ends, Space opens or closes. Enter opens the file, as a click on its name. In a list to pick from, Space
	 * picks, and Enter is the page's around it.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (!plainKey(e)) return;
		const i = stops.findIndex((l) => l.id === tabStop);
		const line = stops[i];
		if (!line) return;
		const open = opened(line);
		const to = (j: number) => go(stops[clampIndex(j, stops.length)]);
		const keys: Record<string, () => void> = {
			ArrowDown: () => to(i + 1),
			ArrowUp: () => to(i - 1),
			PageDown: () => to(i + PAGE),
			PageUp: () => to(i - PAGE),
			Home: () => to(0),
			End: () => to(stops.length - 1),
			ArrowRight() {
				if (open === false) toggle(line);
				else if (open && stops[i + 1]?.depth > line.depth) to(i + 1);
			},
			ArrowLeft() {
				if (open) return toggle(line);
				const parent = stops.findLastIndex(
					(l, j) => j < i && l.depth < line.depth
				);
				if (parent >= 0) to(parent);
			},
			' '() {
				if (line.kind === 'more') showMore(line);
				else if (picks && line.kind === 'file') picks.toggle(line.node);
				else if (open !== undefined) toggle(line);
			},
			Enter() {
				if (line.kind === 'more') showMore(line);
				else if (line.kind === 'web') toggle(line);
				else if (line.kind === 'fence') onjump?.(line.fence.path);
				else lineEl(line.id)?.querySelector('a')?.click();
			}
		};
		const act = keys[e.key];
		if (!act || (picks && act === keys.Enter && line.kind === 'file')) return;
		e.preventDefault();
		act();
	}

	const heading = (line: Line & { kind: 'heading' }) =>
		t(`linked.${line.group}` as const, { n: format(line.count) });
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- paths in the reader's folder, which the host opens, and pages on the web: never an app route -->
<ul
	bind:this={root}
	class="au-linked list"
	role="tree"
	aria-label={t('linked.list')}
	{onkeydown}
	{onfocusin}
>
	{#each lines as line (line.id)}
		{#if line.kind === 'heading'}
			<li
				role="none"
				class={['heading', { warn: line.group === 'missing' }]}
			>
				{#if picks && line.group === 'linked'}
					<label class="all">
						<input
							type="checkbox"
							checked={picks.all === 'all'}
							indeterminate={picks.all === 'some'}
							onchange={(e) => {
								picks.toggleAll();
								// Drawn as the files are, not as the click left it.
								e.currentTarget.checked = picks.all === 'all';
							}}
						/>
						{heading(line)}
					</label>
				{:else}{heading(line)}{/if}
			</li>
		{:else if line.kind === 'note'}
			<li
				role="none"
				class="note"
				style:--depth={line.depth}
			>
				{noteOf(line.read)}
			</li>
		{:else}
			{const open = $derived(opened(line))}
			<li role="none">
				<div
					class={[
						'line',
						{
							match:
								(line.kind === 'file' && matches(line.id, line.node.file.name))
								|| (line.kind === 'fence' && matches(line.id, line.fence.name))
								|| (line.kind === 'page' && matches(line.id, line.href)),
							current: line.id === current
						}
					]}
					style:--depth={line.depth}
					role="treeitem"
					aria-selected={line.id === current}
					aria-level={line.depth + 1}
					aria-expanded={open}
					aria-describedby={line.kind === 'file'
					&& picks?.saidOf(line.node).length
						? saidId(line)
						: undefined}
					aria-checked={line.kind === 'file'
						? picks?.boxOf(line.node)?.checked
						: undefined}
					tabindex={line.id === tabStop ? 0 : -1}
					data-line={line.id}
				>
					{#if line.kind === 'more'}
						<button
							class="link"
							tabindex="-1"
							onclick={() => showMore(line)}
						>
							{t('value.showMoreOf', {
								step: format(Math.min(STEP, line.left)),
								n: format(line.left)
							})}
						</button>
					{:else if line.kind === 'fence'}
						{const { fence } = $derived(line)}
						<span class="opener"></span>
						<LinkedFileIcon lang={fence.lang} />
						{#if onjump}
							<button
								class="link name"
								tabindex="-1"
								onclick={() => onjump(fence.path)}
								{@attach whenCut()}
							>
								{fence.name}
							</button>
						{:else}<span class="name">{fence.name}</span>{/if}
					{:else if line.kind === 'page'}
						<a
							href={line.href}
							target="_blank"
							rel="noreferrer noopener"
							tabindex="-1"
							class="link name"
							{@attach whenCut()}
						>
							{line.href}
						</a>
					{:else if line.kind === 'web'}
						<button
							class="web"
							tabindex="-1"
							onclick={() => toggle(line)}
						>
							<IconChevronRight
								class="chevron {line.opened ? 'open' : ''}"
								aria-hidden="true"
							/>
							<IconGlobe
								class="globe"
								aria-hidden="true"
							/>
							{t('linked.web', { count: line.count, n: format(line.count) })}
						</button>
					{:else}
						{const { file } = $derived(line.node)}
						{#if line.node.opens}
							<button
								class="opener"
								tabindex="-1"
								aria-label={t('linked.open', { file: file.name })}
								onclick={() => toggle(line)}
							>
								<IconChevronRight
									class="chevron {open ? 'open' : ''}"
									aria-hidden="true"
								/>
							</button>
						{:else}<span class="opener"></span>{/if}
						{#if picks}
							{const box = $derived(picks.boxOf(line.node))}
							<!-- The line says its state; the box is for the pointer. -->
							<label class="pick">
								{#if box}
									<input
										type="checkbox"
										tabindex="-1"
										aria-hidden="true"
										checked={box.checked}
										disabled={box.fixed}
										onchange={() => picks.toggle(line.node)}
									/>
								{/if}
								<LinkedFileLine
									node={line.node}
									{format}
									grouped={line.depth === 0}
									told={box ? (picks.sizeOf(line.node) ?? '') : undefined}
									plain
								/>
							</label>
						{:else}
							<LinkedFileLine
								node={line.node}
								{format}
								grouped={line.depth === 0}
							/>
						{/if}
					{/if}
				</div>
				{#if picks && line.kind === 'file'}
					<div id={saidId(line)}>
						{#each picks.saidOf(line.node) as said (said.text)}
							<p
								class={['said', { warn: said.warn }]}
								style:--depth={line.depth}
							>
								{said.text}
							</p>
						{/each}
					</div>
				{/if}
			</li>
		{/if}
	{/each}
</ul>

<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	@layer reset, base, components;
	@layer components {
		.list {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.heading {
			padding: 0.75rem 0.5rem 0.25rem;
			font-size: var(--text-xs);
			font-weight: 600;
			color: var(--color-muted);
		}
		.line,
		.note {
			padding-block: 0.25rem;
			padding-inline: calc(0.25rem + min(var(--depth), 12) * 1.25rem) 0.5rem;
		}
		.note {
			/* Under the name above it: past the arrow. */
			text-indent: 1.5rem;
			color: var(--color-muted);
		}
		.line {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			border-radius: var(--radius-sm);
			outline: none;
			&.match {
				box-shadow: inset 3px 0 0 var(--color-accent-solid);
			}
			&.current {
				background-color: var(--color-accent-soft);
				box-shadow: 0 0 0 2px var(--color-accent-solid);
			}
			&:focus-visible {
				box-shadow: 0 0 0 2px var(--color-accent-line);
			}
			@media (hover: hover) {
				&:not(.current):hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.all,
		.pick {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.pick {
			flex: 1;
			min-width: 0;
		}
		.all input,
		.pick input {
			flex: none;
			width: 1rem;
			height: 1rem;
			accent-color: var(--color-accent-solid);
		}
		/* Under the name: past the arrow and the box. */
		.said {
			padding-inline: calc(4.75rem + min(var(--depth), 12) * 1.25rem) 0.5rem;
			padding-bottom: 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			overflow-wrap: anywhere;
		}
		.opener {
			flex: none;
			width: 1rem;
			height: 1rem;
		}
		.web {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.list :global(.chevron) {
			width: 1rem;
			height: 1rem;
			color: var(--color-ink-soft);
			transition: rotate 150ms cubic-bezier(0.4, 0, 0.2, 1);
		}
		.list :global(.chevron.open) {
			rotate: 90deg;
		}
		.list :global(.globe) {
			flex: none;
			width: 1rem;
			height: 1rem;
			color: var(--color-muted);
		}
		.name {
			flex: 0 1 auto;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.warn {
			color: var(--color-warn);
		}
		@media (pointer: coarse) {
			.pick,
			.all {
				min-height: 2.25rem;
			}
		}
	}
</style>
