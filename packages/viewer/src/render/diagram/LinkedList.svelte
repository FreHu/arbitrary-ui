<script lang="ts">
	import { tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconGlobe from '~icons/lucide/globe';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { clampIndex } from '../clamp';
	import { inBackground } from '../in-background';
	import { whenCut } from '../tooltip.svelte.ts';
	import { plainKey } from '../typing';
	import LinkedFileIcon from './LinkedFileIcon.svelte';
	import {
		linesOf,
		STEP,
		type FileNode,
		type LinkedFilesModel,
		type Line
	} from './linked-files.svelte.ts';

	/**
	 * Lists the files a markdown document shows and links to, missing ones first. A linked document opens in place,
	 * to list its own. Its keys are a file tree's: see onkeydown.
	 */
	let {
		model,
		web,
		format,
		matches,
		current
	}: {
		model: LinkedFilesModel;
		/** Lists the addresses of the web pages the document links to. */
		web: readonly string[];
		/** Writes a count. */
		format: (n: number) => string;
		/** Tells whether the search matches a name. */
		matches: (name: string) => boolean;
		/** Holds the id of the line of the match in view. */
		current?: string;
	} = $props();

	/** Counts the files shown past the first STEP, by what lists them. */
	const more = new SvelteMap<string, number>();
	let webOpen = $state(false);
	const lines = $derived(linesOf(model, web, more, webOpen));
	/** Lists the lines the keyboard goes to. */
	const stops = $derived(
		lines.filter((l) => l.kind !== 'heading' && l.kind !== 'note')
	);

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
		if (line.kind === 'web') webOpen = !webOpen;
		else if (line.kind === 'file') inBackground(model.toggle(line.node));
	}
	/** Shows more files of a group or a document, and keeps the keyboard at the first of them. */
	function showMore(line: Line & { kind: 'more' }) {
		const i = stops.indexOf(line);
		more.set(line.of, (more.get(line.of) ?? STEP) + STEP);
		go(stops[i]);
	}

	const PAGE = 20;
	/**
	 * Reads keys as the outline does: Up and Down move, Right opens or steps in, Left closes or steps out, Home and End
	 * go to the ends, Space opens or closes. Enter opens the file, as a click on its name.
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
				else if (open !== undefined) toggle(line);
			},
			Enter() {
				if (line.kind === 'more') showMore(line);
				else if (line.kind === 'web') toggle(line);
				else lineEl(line.id)?.querySelector('a')?.click();
			}
		};
		const act = keys[e.key];
		if (!act) return;
		e.preventDefault();
		act();
	}

	/** Says what there is to know of a file past its name. */
	function told({ file, inside, depth }: FileNode): string {
		const { times, found, shown } = file;
		return [
			inside === 'top' && t('linked.isThis'),
			inside === 'above' && t('linked.isAbove'),
			// The document's own are under a heading that says it.
			depth > 0 && shown && t('linked.isShown'),
			times > 1 && t('linked.times', { count: times, n: format(times) }),
			depth > 0 && found === 'missing' && t('linked.notFound'),
			found === 'outside' && t('linked.outside')
		]
			.filter(Boolean)
			.join(' · ');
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
				{heading(line)}
			</li>
		{:else if line.kind === 'note'}
			<li
				role="none"
				class="note"
				style:--depth={line.depth}
			>
				{#if line.says === 'reading'}{t('linked.reading')}
				{:else if line.says === 'none'}{t('linked.none')}
				{:else if line.reason}
					{t('linked.failedBecause', { reason: line.reason })}
				{:else}{t('linked.failed')}{/if}
			</li>
		{:else}
			{const open = $derived(opened(line))}
			<li role="none">
				<div
					class={[
						'line',
						{
							match:
								(line.kind === 'file' && matches(line.node.file.name))
								|| (line.kind === 'page' && matches(line.href)),
							current: line.id === current
						}
					]}
					style:--depth={line.depth}
					role="treeitem"
					aria-selected={line.id === current}
					aria-level={line.depth + 1}
					aria-expanded={open}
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
						<LinkedFileIcon {file} />
						<a
							href={file.href}
							tabindex="-1"
							class={['link name', { warn: file.found === 'missing' }]}
							{@attach whenCut()}
						>
							{file.name}
						</a>
						<span
							class="folder"
							{@attach whenCut()}
						>
							{file.folder}
						</span>
						<span class="told">{told(line.node)}</span>
					{/if}
				</div>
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
		/* The name keeps its room; its folder is cut first. */
		.name {
			flex: 0 1 auto;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.folder {
			flex: 0 1000 auto;
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: var(--text-xs);
			color: var(--color-muted);
		}
		.told {
			flex: none;
			margin-left: auto;
			font-size: var(--text-xs);
			color: var(--color-muted);
		}
		.warn {
			color: var(--color-warn);
		}
	}
</style>
