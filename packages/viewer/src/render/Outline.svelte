<script lang="ts">
	import { tick, untrack } from 'svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/hints';
	import { isBranch, leafText } from '@arbitrary-ui/core/infer/find';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from './in-background';
	import { clampIndex } from './clamp';
	import { EXPAND_LEVELS } from './expand-levels';
	import { copyText } from './clipboard';
	import { DocumentFind } from './document-find.svelte';
	import FindBox from './FindBox.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import { settings, type Reveal } from './context';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { MenuItem } from './menu';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import MarkdownOutline from './MarkdownOutline.svelte';
	import { toggleIn } from './table-view';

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
		ongo,
		locale
	}: {
		/** Sets how numbers are written; unset, as the page's settings say (see RenderSettings). */
		locale?: string;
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
		/** Goes to a markdown heading, by its path, where the host shows the document (see MarkdownOutline). */
		ongo?: (path: Path) => void;
	} = $props();

	/** Counts the items a list or object shows before "Show more", and how many each click adds. */
	const STEP = 100;
	/** A top level this small opens its children too. */
	const SMALL_TOP = 20;
	/** Longer values show this many characters until opened in full. */
	const LONG = 280;
	/** Caps the levels of indent drawn; deeper lines indent no further, or they'd run off the pane. */
	const MAX_INDENT = 48;

	/** Holds opened objects and lists. A parsed document holds no object twice, so each is one place. */
	const open = new SvelteSet<object>();
	/** Holds how many entries an opened object or list shows; STEP when it isn't here. */
	const shown = new SvelteMap<object, number>();
	/** Holds long values shown in full, by line id. */
	const full = new SvelteSet<string>();
	/**
	 * Holds spellings already read, by object and how many entries were asked for. A cache, not state:
	 * filled while the lines are worked out, so it must not make them work out again.
	 */
	let written = new WeakMap<
		object,
		Map<number, Map<string, string> | undefined>
	>();
	/** Holds a number for each object and list, for short line ids. */
	let ids = new WeakMap<object, number>();
	let nextId = 1;
	function idOf(o: object) {
		let id = ids.get(o);
		if (id === undefined) ids.set(o, (id = nextId++));
		return id;
	}

	/** Counts the entries an object or list has; 0 for anything else. */
	function sizeOf(v: unknown) {
		if (!isBranch(v)) return 0;
		return Array.isArray(v) ? v.length : Object.keys(v).length;
	}
	/** Returns an object's or list's first `limit` entries. */
	function firstEntries(
		v: object,
		limit: number
	): [string | number, unknown][] {
		if (Array.isArray(v))
			return v.slice(0, limit).map((x, i) => [i, x] as [number, unknown]);
		return Object.keys(v)
			.slice(0, limit)
			.map((k) => [k, (v as Record<string, unknown>)[k]]);
	}
	function childAt(v: unknown, segment: string | number): unknown {
		if (!isBranch(v)) return undefined;
		if (Array.isArray(v)) return v[Number(segment)];
		return Object.hasOwn(v, segment)
			? (v as Record<string, unknown>)[segment]
			: undefined;
	}
	const indexIn = (v: object, segment: string | number) =>
		Array.isArray(v)
			? Number(segment)
			: Object.keys(v).indexOf(String(segment));

	// A new document starts closed again, its top level open.
	$effect.pre(() => {
		const v = value;
		untrack(() => reset(v));
	});
	function reset(v: unknown) {
		open.clear();
		shown.clear();
		full.clear();
		written = new WeakMap();
		ids = new WeakMap();
		if (!isBranch(v)) return;
		open.add(v);
		if (sizeOf(v) <= SMALL_TOP)
			for (const [, child] of firstEntries(v, SMALL_TOP))
				if (sizeOf(child)) open.add(child as object);
	}

	interface Line {
		/** Holds a short, unique id: the parent's number and the key. */
		id: string;
		parent?: Line;
		depth: number;
		key?: string | number;
		value: unknown;
		/** Holds the number as the text writes it. */
		spelled?: string;
		/** Counts entries, for an object or list with any. */
		size: number;
		opened: boolean;
	}
	interface More {
		more: true;
		id: string;
		of: object;
		depth: number;
		limit: number;
		left: number;
	}

	function pathOf(line: Line): Path {
		const path: (string | number)[] = [];
		for (let l: Line | undefined = line; l?.parent; l = l.parent)
			path.push(l.key!);
		return path.reverse();
	}

	/** Finds how the numbers of an object's shown entries are written, if any of them is a number. */
	function spellingsOf(line: Line, limit: number) {
		if (!spellings) return undefined;
		const o = line.value as object;
		let byLimit = written.get(o);
		// Part of the cache above, not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		if (!byLimit) written.set(o, (byLimit = new Map()));
		if (!byLimit.has(limit)) {
			const numbers = firstEntries(o, limit).some(
				([, v]) => typeof v === 'number' || typeof v === 'bigint'
			);
			byLimit.set(limit, numbers ? spellings(pathOf(line), limit) : undefined);
		}
		return byLimit.get(limit);
	}

	/** Lists every line to draw, in order: a stack of what is still to visit, last pushed first out. */
	const lines = $derived.by(() => {
		const out: (Line | More)[] = [];
		const size = sizeOf(value);
		const todo: (Line | More)[] = [
			{
				id: '0:',
				depth: 0,
				value,
				size,
				opened: size > 0 && open.has(value as object)
			}
		];
		while (todo.length) {
			const line = todo.pop()!;
			out.push(line);
			if ('more' in line || !line.opened) continue;
			const o = line.value as object;
			const id = idOf(o);
			const limit = shown.get(o) ?? STEP;
			const spelled = spellingsOf(line, limit);
			const children: (Line | More)[] = firstEntries(o, limit).map(([k, v]) => {
				const size = sizeOf(v);
				return {
					id: `${id}:${k}`,
					parent: line,
					depth: line.depth + 1,
					key: k,
					value: v,
					spelled: spelled?.get(String(k)),
					size,
					opened: size > 0 && open.has(v as object)
				};
			});
			if (line.size > limit)
				children.push({
					more: true,
					id: `${id}+`,
					of: o,
					depth: line.depth + 1,
					limit,
					left: line.size - limit
				});
			for (let i = children.length - 1; i >= 0; i--) todo.push(children[i]);
		}
		return out;
	});

	/**
	 * Yields the objects and lists below `v`, as far as each one's shown entries reach, `v` included;
	 * given `levels`, only that many levels down from `v`.
	 */
	function* below(v: unknown, levels = Infinity) {
		const todo: [unknown, number][] = [[v, 0]];
		while (todo.length) {
			const [o, level] = todo.pop()!;
			if (!sizeOf(o) || level >= levels) continue;
			yield o as object;
			for (const [, child] of firstEntries(
				o as object,
				shown.get(o as object) ?? STEP
			))
				todo.push([child, level + 1]);
		}
	}
	const expandAll = (v: unknown) => {
		for (const o of below(v, EXPAND_LEVELS)) open.add(o);
	};
	const collapseAll = (v: unknown) => {
		for (const o of below(v)) open.delete(o);
	};

	const lineById = (id: string | undefined) =>
		lines.find((l): l is Line => !('more' in l) && l.id === id);

	/** Holds the line under the pointer, by its place in `lines`. */
	let hover = $state<number>();
	/**
	 * Finds the guide to light up for the hovered line: its own children's when it is opened, else its
	 * parent's. A block's lines follow its own line without a gap, so it runs until the depth
	 * drops back.
	 */
	const lit = $derived.by(() => {
		if (hover === undefined || !lines[hover]) return undefined;
		const here = lines[hover];
		let owner = hover;
		if ('more' in here || !here.opened)
			while (owner > 0 && lines[owner].depth >= here.depth) owner--;
		const depth = lines[owner].depth;
		// Past the drawn indent the guides stop, and there's none to light.
		if (depth >= MAX_INDENT) return undefined;
		let to = owner + 1;
		while (to < lines.length && lines[to].depth > depth) to++;
		return {
			from: owner + 1,
			to,
			column: depth
		};
	});
	function onpointerover(e: PointerEvent) {
		const li = (e.target as Element).closest<HTMLElement>('li[data-i]');
		hover = li ? Number(li.dataset.i) : undefined;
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
							label: t('outline.expandAll'),
							onclick: () => expandAll(line.value)
						},
						{
							label: t('outline.collapseAll'),
							onclick: () => collapseAll(line.value)
						},
						{ separator: true as const }
					]
				: []),
			{
				label: t('outline.copyPath'),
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
		const line = lineById(el?.dataset.outline);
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
		const line = lineById(el?.dataset.outline);
		if (el && line) el.dataset.path = JSON.stringify(pathOf(line));
	}

	let root = $state<HTMLElement>();
	$effect(() => {
		if (!reveal) return;
		const { path } = reveal;
		untrack(() => revealPath(path));
	});
	/**
	 * Walks `path` through the document as far as it goes; `each` gets every object or list on the
	 * way and the entry's position in it. Returns the id of the line it ends on.
	 */
	function walk(path: Path, each?: (o: object, at: number) => void) {
		let node: unknown = value;
		let id = '0:';
		for (const segment of path) {
			if (!isBranch(node)) break;
			const at = indexIn(node, segment);
			if (at < 0 || at >= sizeOf(node)) break;
			each?.(node, at);
			id = `${idOf(node)}:${Array.isArray(node) ? at : String(segment)}`;
			node = childAt(node, segment);
		}
		return id;
	}
	function revealPath(path: Path) {
		// Open the way and page far enough, as far as the path runs through the document.
		const target = walk(path, (o, at) => {
			open.add(o);
			if (at >= (shown.get(o) ?? STEP))
				shown.set(o, Math.ceil((at + 1) / STEP) * STEP);
		});
		inBackground(
			tick().then(() => {
				const el = root?.querySelector<HTMLElement>(
					`[data-outline="${CSS.escape(target)}"]`
				);
				if (!el) return;
				el.scrollIntoView({ block: 'center' });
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
		const v = value;
		untrack(() => find.setDocument(v));
	});
	const found = $derived(find.found);
	/** Holds the lines that match, by id, for the shown matches. */
	const paths = $derived(found?.paths);
	const matched = $derived(new Set(paths?.map((p) => walk(p)) ?? []));
	const current = $derived(
		find.at !== undefined && found?.paths[find.at]
			? walk(found.paths[find.at])
			: undefined
	);
	// The match gone to comes into view, its line the keyboard's.
	$effect(() => {
		const c = find.current;
		if (c)
			untrack(() => {
				revealPath(c.path);
				active = walk(c.path);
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
		lines.some((l) => l.id === active) ? active : lines[0]?.id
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
		const i = lines.findIndex((l) => l.id === tabStop);
		const line = lines[i];
		if (!line) return;
		const branch = !('more' in line) && line.size > 0;
		const to = (j: number) => focusLine(lines[clampIndex(j, lines.length)]?.id);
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
				to(lines.length - 1);
				break;
			case 'ArrowRight':
				if (branch && !line.opened) open.add(line.value as object);
				else if (branch) to(i + 1);
				break;
			case 'ArrowLeft': {
				if (branch && line.opened) {
					open.delete(line.value as object);
					break;
				}
				let parent = i - 1;
				while (parent >= 0 && lines[parent].depth >= line.depth) parent--;
				if (parent >= 0) to(parent);
				break;
			}
			case 'Enter':
			case ' ':
				if ('more' in line) shown.set(line.of, line.limit + STEP);
				else if (branch) toggleIn(open, line.value as object);
				else toggleIn(full, line.id);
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

	/** Writes a value with nothing to open with core's leafText, a string quoted and an empty object or list as in JSON. */
	function shownText(v: unknown) {
		if (typeof v === 'string') return JSON.stringify(v);
		// A function or a symbol has no text: its kind stands in.
		return leafText(v) ?? JSON.stringify(v) ?? typeof v;
	}
	/** Gives each kind of value its own colour, so text, numbers and the rest tell apart at a glance. */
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
				<FindBox
					bind:query={find.query}
					bind:regex={find.regex}
					label={t('outline.search')}
					status={find.status(fmt)}
					busy={find.searching}
					problem={find.problem}
					canStep={!!found?.paths.length}
					onstep={(by) => find.step(by)}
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
				onpointerleave={() => (hover = undefined)}
			>
				{#each lines as line, i (line.id)}
					{@const lights = lit && i >= lit.from && i < lit.to}
					<li
						role="none"
						class="au-outline-guides"
						class:au-outline-lit={lights}
						data-i={i}
						style:--depth={Math.min(line.depth, MAX_INDENT)}
						style:--lit={lights ? lit.column : undefined}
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
									onclick={() => shown.set(line.of, line.limit + STEP)}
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
										onclick={() => toggleIn(open, line.value as object)}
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
									{@const text = line.spelled ?? shownText(line.value)}
									{@const cut = text.length > LONG && !full.has(line.id)}
									<span class="au-outline-value value {leafClass(line.value)}">
										{cut ? `${text.slice(0, LONG)}…` : text}
										{#if text.length > LONG}
											<button
												class="link chars"
												tabindex={-1}
												onclick={() => toggleIn(full, line.id)}
											>
												{cut
													? t('value.moreChars', {
															count: text.length - LONG,
															n: String(text.length - LONG)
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
