<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
	import { isBranch } from '@arbitrary-ui/core/infer/find';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { charsAfter, cutText } from '@arbitrary-ui/core/infer/shorten';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '../in-background';
	import { bringIntoView } from '../bring-into-view';
	import { clampIndex } from '../clamp';
	import {
		OutlineModel,
		pathOf,
		shownText,
		STEP,
		LONG,
		MAX_INDENT,
		type Line
	} from './outline-model.svelte';
	import { copyText } from '../clipboard';
	import { DocumentFind, type Searchable } from '../find/document-find.svelte';
	import DocumentFindBox from '../find/DocumentFindBox.svelte';
	import ContextMenu from '../ContextMenu.svelte';
	import { settings, type Reveal } from '../context';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { MenuItem } from '../menu';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import MarkdownOutline from '../markdown/MarkdownOutline.svelte';
	import { plainKey } from '../typing';

	/**
	 * Shows the document as it is: keys and values, indented, each object and list closed until opened.
	 * Nothing is guessed about its shape, so it reads every document the same way.
	 *
	 * Drawn as one flat list of lines, worked out with a stack rather than by recursion, and
	 * each line named by a short id rather than its whole path: a document nested thousands of
	 * levels deep, opened all the way, neither overflows the call stack nor fills memory with
	 * paths. A line's path is put together only when asked for.
	 */
	let {
		value,
		reveal,
		markPaths = false,
		spellings,
		find: shared,
		searchable,
		ongo,
		onshowonly,
		locale
	}: {
		/** Sets how numbers are written; unset, as the page's settings say (see RenderSettings). */
		locale?: string;
		/** Shows only a line's object or list, by its path (Show only this); unset, the menu doesn't offer it. */
		onshowonly?: (path: Path) => void;
		value: unknown;
		/** Gives a path to open the way to, bring into view and flash. */
		reveal?: Reveal;
		/** A line carries its path (`data-path`) once Alt is held on it, for Alt+click to find it in the text. */
		markPaths?: boolean;
		/**
		 * Holds how the numbers among an object's or list's first `limit` entries are written in the text
		 * it was read from, by key; shown in place of the value's own printing (`-0`, `1.0`).
		 */
		spellings?: (path: Path, limit: number) => Map<string, string> | undefined;
		/** Takes a find shared with other views of the document, which its host gives the document to: no box of the outline's own. */
		find?: DocumentFind;
		/** Holds the document as its own find searches it, masks applied; unset, `value`. */
		searchable?: Searchable;
		/** Goes to a markdown heading, by its path, where the host shows the document (see MarkdownOutline). */
		ongo?: (path: Path) => void;
	} = $props();

	const model = new OutlineModel(
		() => value,
		() => spellings
	);
	// A new document starts closed again, its top level open.
	$effect.pre(() => {
		const v = value;
		untrack(() => model.reset(v));
	});

	function onpointerover(e: PointerEvent) {
		const li = (e.target as Element).closest<HTMLElement>('li[data-i]');
		model.hover = li ? Number(li.dataset.i) : undefined;
	}

	let menu = $state.raw<{ x: number; y: number; line: Line; el: Element }>();
	const menuItems = $derived.by((): MenuItem[] => {
		if (!menu) return [];
		const { line, el } = menu;
		const at = pathPattern(pathOf(line));
		return [
			{ title: at },
			...(line.size
				? [
						{
							label: t('common.expandAll'),
							onclick: () => model.expandAll(line.value)
						},
						{
							label: t('common.collapseAll'),
							onclick: () => model.collapseAll(line.value)
						},
						...(onshowonly && pathOf(line).length
							? [
									{
										label: t('select.showOnly'),
										onclick: () => onshowonly(pathOf(line))
									}
								]
							: []),
						{ separator: true as const }
					]
				: []),
			{
				label: t('common.copyPath'),
				onclick: () => {
					copyText(at, el);
				}
			},
			{
				label: t('outline.copyValue'),
				onclick: () => {
					copyText(
						line.spelled
							?? (typeof line.value === 'string'
								? line.value
								: (stringify(line.value, 2) ?? shownText(line.value))),
						el
					);
				}
			}
		];
	});
	const lineEl = (e: Event) =>
		(e.target as Element).closest<HTMLElement>('[data-outline]');
	function oncontextmenu(e: MouseEvent) {
		const el = lineEl(e);
		const line = model.lineById(el?.dataset.outline);
		if (!el || !line) return;
		e.preventDefault();
		menu = {
			x: e.clientX,
			y: e.clientY,
			line,
			el
		};
	}
	/** Runs before the click that follows, so Alt+click finds the value by the line's `data-path`. */
	function onpointerdown(e: PointerEvent) {
		if (!markPaths || !e.altKey) return;
		const el = lineEl(e);
		const line = model.lineById(el?.dataset.outline);
		if (el && line) el.dataset.path = stringify(pathOf(line));
	}

	let root = $state<HTMLElement>();
	$effect(() => {
		if (!reveal) return;
		const { path } = reveal;
		untrack(() => revealPath(path));
	});
	function revealPath(path: Path) {
		const target = model.reveal(path);
		inBackground(
			tick().then(() => {
				const el = root?.querySelector<HTMLElement>(
					`[data-outline="${CSS.escape(target)}"]`
				);
				if (!el) return;
				bringIntoView(el, 'center');
				el.classList.remove('au-outline-flash');
				// Restarts the animation when the same line flashes again.
				void el.offsetWidth;
				el.classList.add('au-outline-flash');
			})
		);
	}

	// svelte-ignore state_referenced_locally
	const find = shared ?? new DocumentFind();
	const s = settings();
	const fmt = (n: number) => formatCount(n, locale ?? s.format.locale);
	$effect(() => {
		if (shared || value instanceof MarkdownDoc) return;
		const s = searchable;
		const v = s ? s.value : value;
		untrack(() => find.setDocument(v, undefined, undefined, s?.masks));
	});
	const found = $derived(find.found);
	/** Holds the lines that match, by id, for the shown matches. */
	const paths = $derived(found?.paths);
	const matched = $derived(new Set(paths?.map((p) => model.walk(p)) ?? []));
	const current = $derived(
		find.at !== undefined && find.current
			? model.walk(find.current.path)
			: undefined
	);
	// The match gone to comes into view, its line the keyboard's.
	$effect(() => {
		const c = find.current;
		if (c)
			untrack(() => {
				revealPath(c.path);
				active = model.walk(c.path);
			});
	});
	/** Picks a line's background: the match in view, another match, or none but on hover. */
	function tint(id: string) {
		if (id === current) return 'au-outline-current current';
		if (matched.has(id)) return 'au-outline-match match';
		return '';
	}

	/**
	 * Finds the line the keyboard is on: the outline's one tab stop, as in a file tree. Falls back to
	 * the first line when it's gone (closed away, or another document).
	 */
	let active = $state<string>();
	const tabStop = $derived(
		model.lines.some((l) => l.id === active) ? active : model.lines[0]?.id
	);
	function focusLine(id: string | undefined) {
		if (id === undefined) return;
		active = id;
		inBackground(
			tick().then(() => {
				const el = root?.querySelector<HTMLElement>(
					`[data-outline="${CSS.escape(id)}"]`
				);
				el?.focus({ preventScroll: true });
				el?.scrollIntoView({ block: 'nearest' });
			})
		);
	}
	function onfocusin(e: FocusEvent) {
		const id = lineEl(e)?.dataset.outline;
		if (id !== undefined) active = id;
	}

	/** Sets how far Page Up and Page Down move, in lines. */
	const PAGE = 20;
	/**
	 * Reads keys as a file tree takes them: Up and Down move, Right opens or steps into the first child,
	 * Left closes or steps out to the parent, Home and End go to the ends, Enter and Space open or
	 * close, Shift+F10 or the menu key opens the line's menu.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (e.target instanceof HTMLInputElement) return;
		// An arrow with Alt or Ctrl held is the browser's: Alt+Left goes back.
		if (!plainKey(e) && e.key !== 'Enter' && e.key !== ' ') return;
		const i = model.lines.findIndex((l) => l.id === tabStop);
		const line = model.lines[i];
		if (!line) return;
		const branch = !('more' in line) && line.size > 0;
		const to = (j: number) =>
			focusLine(model.lines[clampIndex(j, model.lines.length)]?.id);
		switch (e.key) {
			case 'ArrowDown':
				to(i + 1);
				break;
			case 'ArrowUp':
				to(i - 1);
				break;
			case 'PageDown':
				to(i + PAGE);
				break;
			case 'PageUp':
				to(i - PAGE);
				break;
			case 'Home':
				to(0);
				break;
			case 'End':
				to(model.lines.length - 1);
				break;
			case 'ArrowRight':
				if (branch && !line.opened) model.open.add(line.value as object);
				else if (branch) to(i + 1);
				break;
			case 'ArrowLeft': {
				if (branch && line.opened) {
					model.open.delete(line.value as object);
					break;
				}
				const parent = model.parentIndex(i);
				if (parent >= 0) to(parent);
				break;
			}
			case 'Enter':
			case ' ':
				model.activate(line);
				break;
			case 'ContextMenu':
			case 'F10': {
				if (e.key === 'F10' && !e.shiftKey) return;
				const el = lineEl(e);
				if (!el || 'more' in line) return;
				const r = el.getBoundingClientRect();
				menu = {
					x: r.left + 16,
					y: r.bottom,
					line,
					el
				};
				break;
			}
			default:
				return;
		}
		e.preventDefault();
	}

	/** Gives each kind of value its own color, so text, numbers and the rest tell apart at a glance. */
	function leafClass(v: unknown) {
		if (typeof v === 'string' || v instanceof Date)
			return 'au-outline-string string';
		if (typeof v === 'number' || typeof v === 'bigint')
			return 'au-outline-number number';
		if (typeof v === 'boolean') return 'au-outline-boolean boolean';
		if (isBranch(v)) return 'au-outline-empty quiet';
		return 'au-outline-null quiet null';
	}
	/** Styles a name in an object, or a position in a list, to read quieter. */
	const keyClass = (k: string | number) =>
		typeof k === 'number' ? 'au-outline-index quiet' : 'au-outline-key key';
</script>

{#if value instanceof MarkdownDoc}
	<MarkdownOutline
		doc={value}
		{reveal}
		{markPaths}
		{ongo}
	/>
{:else}<div class="pane">
		{#if !shared}<div
				class="au-outline-search search"
				role="search"
			>
				<DocumentFindBox
					{find}
					label={t('find.placeholder')}
					count={fmt}
					ondown={() => focusLine(current ?? tabStop)}
				/>
			</div>{/if}

		<div class="scroller">
			<!-- Each level indents by one guide's width; the guides are drawn as a background. -->
			<ul
				bind:this={root}
				class="au-outline tree"
				role="tree"
				aria-label={t('app.paneOutline')}
				{oncontextmenu}
				{onkeydown}
				{onfocusin}
				onpointerdowncapture={onpointerdown}
				{onpointerover}
				onpointerleave={() => (model.hover = undefined)}
			>
				{#each model.lines as line, i (line.id)}
					{const lit = $derived(model.lit)}
					{const lights = $derived(lit && i >= lit.from && i < lit.to)}
					<li
						role="none"
						class={['au-outline-guides', { 'au-outline-lit': lights }]}
						data-i={i}
						style:--depth={Math.min(line.depth, MAX_INDENT)}
						style:--lit={lights ? lit?.column : undefined}
					>
						{#if 'more' in line}
							<div
								class="item"
								role="treeitem"
								aria-selected={false}
								aria-level={line.depth + 1}
								tabindex={line.id === tabStop ? 0 : -1}
								data-outline={line.id}
								data-depth={line.depth}
							>
								<button
									class="link more"
									tabindex={-1}
									onclick={() => model.showMore(line)}
								>
									{t('value.showMoreOf', {
										step: String(Math.min(STEP, line.left)),
										n: String(line.left)
									})}
								</button>
							</div>
						{:else}
							<!-- One tab stop for the whole tree: the line, not its buttons, takes focus. -->
							<div
								class="au-outline-line item line {tint(line.id)}"
								role="treeitem"
								aria-selected={line.id === current}
								aria-level={line.depth + 1}
								aria-expanded={line.size ? line.opened : undefined}
								tabindex={line.id === tabStop ? 0 : -1}
								data-outline={line.id}
								data-depth={line.depth}
							>
								{#if line.size}
									<button
										class="opener"
										tabindex={-1}
										onclick={() => model.toggle(line)}
									>
										<IconChevronRight
											class="chevron line-icon {line.opened ? 'open' : ''}"
											aria-hidden="true"
										/>
										{#if line.key !== undefined}
											<span class={keyClass(line.key)}>{line.key}</span>
										{/if}
										<span class="au-outline-count quiet">
											{Array.isArray(line.value)
												? `[${line.size}]`
												: `{${line.size}}`}
										</span>
									</button>
								{:else}
									<span class="glyph"></span>
									{#if line.key !== undefined}
										<!-- The colon by CSS: in the markup, the formatter would part it from the key. -->
										<span class="named {keyClass(line.key)}">
											{line.key}
										</span>
									{/if}
									<!-- An empty object or list has nothing to open: a value of its own, `{}` or `[]`. -->
									{const text = $derived(line.spelled ?? shownText(line.value))}
									{const cut = $derived(
										text.length > LONG && !model.full.has(line.id)
									)}
									{const head = $derived(cutText(text, LONG))}
									{const rest = $derived(charsAfter(text, head.length))}
									<span class="au-outline-value value {leafClass(line.value)}">
										{cut ? `${head}…` : text}
										{#if text.length > LONG}
											<button
												class="link chars"
												tabindex={-1}
												onclick={() => model.toggleFull(line.id)}
											>
												{cut
													? t('value.moreChars', {
															count: rest,
															n: String(rest)
														})
													: t('value.showLess')}
											</button>
										{/if}
									</span>
								{/if}
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	</div>
{/if}
{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menuItems}
		onclose={() => (menu = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.pane {
			display: flex;
			height: 100%;
			min-height: 0;
			flex-direction: column;
		}
		.search {
			flex-shrink: 0;
			border-bottom-width: 1px;
			border-color: var(--color-line);
			background-color: var(--color-surface);
			padding: 0.25rem 0.5rem;
		}
		.scroller {
			min-height: 0;
			flex: 1 1 0%;
			overflow: auto;
			padding: 0.5rem;
		}
		.tree {
			font-family: var(--font-mono);
			font-size: var(--text-xs);
			line-height: 1.25rem;
		}
		.au-outline-guides {
			--guide: 1rem;
			/* A line per level, 0.4rem into each. */
			--guides: repeating-linear-gradient(
				to right,
				transparent 0 0.4rem,
				var(--color-line-strong) 0.4rem calc(0.4rem + 1px),
				transparent calc(0.4rem + 1px) var(--guide)
			);
			padding-left: calc(var(--depth) * var(--guide));
			background-image: var(--guides);
			background-size: calc(var(--depth) * var(--guide)) 100%;
			background-repeat: no-repeat;
		}
		/* The hovered block's guide, over the others. */
		.au-outline-lit {
			background-image:
				linear-gradient(var(--color-ink-soft), var(--color-ink-soft)),
				var(--guides);
			background-size:
				1px 100%,
				calc(var(--depth) * var(--guide)) 100%;
			background-position:
				calc(var(--lit) * var(--guide) + 0.4rem) 0,
				0 0;
		}
		.item {
			border-radius: 0.25rem;
			outline: none;
			&:focus-visible {
				box-shadow: 0 0 0 2px var(--color-accent-line);
			}
		}
		.line {
			display: flex;
			align-items: baseline;
			gap: 0.25rem;
			padding-inline: 0.25rem;
			/* The match in view. */
			&.current {
				background-color: var(--color-accent-soft);
				box-shadow: 0 0 0 2px var(--color-accent-solid);
				&:focus-visible {
					box-shadow: 0 0 0 2px var(--color-accent-line);
				}
			}
			/* Another match. */
			&.match {
				box-shadow: inset 3px 0 0 var(--color-accent-solid);
				&:focus-visible {
					box-shadow:
						inset 3px 0 0 var(--color-accent-solid),
						0 0 0 2px var(--color-accent-line);
				}
			}
			@media (hover: hover) {
				&:not(.current, .match):hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.more {
			margin-left: 1rem;
			border-radius: 0.25rem;
			padding-inline: 0.25rem;
		}
		.opener {
			display: flex;
			min-width: 0;
			align-items: baseline;
			gap: 0.25rem;
			text-align: left;
		}
		/* A leaf's blank in place of a branch's chevron, so their keys line up. */
		.glyph {
			display: inline-block;
			width: 1em;
			flex-shrink: 0;
		}
		.opener :global(.chevron) {
			color: var(--color-ink-soft);
			transition: rotate 150ms cubic-bezier(0.4, 0, 0.2, 1);
		}
		.opener :global(.chevron.open) {
			rotate: 90deg;
		}
		.quiet {
			color: var(--color-ink-soft);
		}
		.null {
			font-style: italic;
		}
		.key {
			color: var(--color-key);
		}
		/* The colon by CSS: in the markup, the formatter would part it from the key. */
		.named {
			/* A long key (a markdown cell's text) wraps in under half the line: its value keeps the rest. */
			flex-shrink: 1;
			min-width: min(12ch, 100%);
			max-width: 45%;
			overflow-wrap: anywhere;
			&::after {
				content: ':';
				color: var(--color-ink-soft);
			}
		}
		.value {
			min-width: 0;
			overflow-wrap: anywhere;
		}
		.string {
			color: var(--color-syntax-string);
		}
		.number {
			color: var(--color-syntax-number);
		}
		.boolean {
			color: var(--color-syntax-boolean);
		}
		.chars {
			font-family: var(--font-sans);
		}
		.au-outline :global(.au-outline-flash) {
			animation: au-outline-flash 1.6s ease-out;
		}
	}
	@keyframes au-outline-flash {
		from {
			background-color: color-mix(
				in oklab,
				var(--color-accent) 25%,
				transparent
			);
		}
	}
</style>
