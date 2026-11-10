<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/hints';
	import { stringify } from '@arbitrary-ui/core/infer/json';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from './clipboard';
	import { DocumentSearch, type Found } from '@arbitrary-ui/core/infer/find';
	import IconChevronDown from '~icons/lucide/chevron-down';
	import IconChevronUp from '~icons/lucide/chevron-up';
	import ContextMenu from './ContextMenu.svelte';
	import type { Reveal } from './context';
	import type { MenuItem } from './menu';

	/**
	 * The document as it is: keys and values, indented, each object and list closed until opened.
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
		spellings
	}: {
		value: unknown;
		/** A path to open the way to, bring into view and flash. */
		reveal?: Reveal;
		/** A line carries its path (`data-path`) once Alt is held on it, for Alt+click to find it in the text. */
		markPaths?: boolean;
		/**
		 * How the numbers among an object's or list's first `limit` entries are written in the text
		 * it was read from, by key; shown in place of the value's own printing (`-0`, `1.0`).
		 */
		spellings?: (path: Path, limit: number) => Map<string, string> | undefined;
	} = $props();

	/** Items a list or object shows before "Show more", and how many each click adds. */
	const STEP = 100;
	/** A top level this small opens its children too. */
	const SMALL_TOP = 20;
	/** Longer values show this many characters until opened in full. */
	const LONG = 280;
	/** Levels of indent drawn; deeper lines indent no further, or they'd run off the pane. */
	const MAX_INDENT = 48;

	/** Opened objects and lists. A parsed document holds no object twice, so each is one place. */
	const open = new SvelteSet<object>();
	/** How many entries an opened object or list shows; STEP when it isn't here. */
	const shown = new SvelteMap<object, number>();
	/** Long values shown in full, by line id. */
	const full = new SvelteSet<string>();
	/**
	 * Spellings already read, by object and how many entries were asked for. A cache, not state:
	 * filled while the lines are worked out, so it must not make them work out again.
	 */
	let written = new WeakMap<
		object,
		Map<number, Map<string, string> | undefined>
	>();
	/** A number for each object and list, for short line ids. */
	let ids = new WeakMap<object, number>();
	let nextId = 1;
	function idOf(o: object) {
		let id = ids.get(o);
		if (id === undefined) ids.set(o, (id = nextId++));
		return id;
	}

	const isBranch = (v: unknown): v is object =>
		typeof v === 'object' && v !== null && !(v instanceof Date);
	/** How many entries an object or list has; 0 for anything else. */
	function sizeOf(v: unknown) {
		if (!isBranch(v)) return 0;
		return Array.isArray(v) ? v.length : Object.keys(v).length;
	}
	/** An object's or list's first `limit` entries. */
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
		/** Short and unique: the parent's number and the key. */
		id: string;
		parent?: Line;
		depth: number;
		key?: string | number;
		value: unknown;
		/** The number as the text writes it. */
		spelled?: string;
		/** Entries, for an object or list with any. */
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

	/** How the numbers of an object's shown entries are written, if any of them is a number. */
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

	/** Every line to draw, in order: a stack of what is still to visit, last pushed first out. */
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

	function toggle(o: object) {
		if (open.has(o)) open.delete(o);
		else open.add(o);
	}

	/** The objects and lists below `v`, as far as each one's shown entries reach, `v` included. */
	function* below(v: unknown) {
		const todo: unknown[] = [v];
		while (todo.length) {
			const o = todo.pop();
			if (!sizeOf(o)) continue;
			yield o as object;
			for (const [, child] of firstEntries(
				o as object,
				shown.get(o as object) ?? STEP
			))
				todo.push(child);
		}
	}
	const expandAll = (v: unknown) => {
		for (const o of below(v)) open.add(o);
	};
	const collapseAll = (v: unknown) => {
		for (const o of below(v)) open.delete(o);
	};

	const lineById = (id: string | undefined) =>
		lines.find((l): l is Line => !('more' in l) && l.id === id);

	/** The line under the pointer, by its place in `lines`. */
	let hover = $state<number>();
	/**
	 * The guide to light up for the hovered line: its own children's when it is opened, else its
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
		return { from: owner + 1, to, column: depth };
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
			{ label: t('outline.copyPath'), onclick: () => void copyText(at, el) },
			{
				label: t('outline.copyValue'),
				onclick: () =>
					void copyText(
						line.spelled
							?? (typeof line.value === 'string'
								? line.value
								: (stringify(line.value, 2) ?? leafText(line.value))),
						el
					)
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
		menu = { x: e.clientX, y: e.clientY, line, el };
	}
	/** Before the click that follows: Alt+click finds the value by the line's `data-path`. */
	function onpointerdown(e: PointerEvent) {
		if (!markPaths || !e.altKey) return;
		const el = lineEl(e);
		const line = lineById(el?.dataset.outline);
		if (el && line) el.dataset.path = JSON.stringify(pathOf(line));
	}

	let root: HTMLElement;
	$effect(() => {
		if (!reveal) return;
		const { path } = reveal;
		untrack(() => revealPath(path));
	});
	/**
	 * Walks `path` through the document as far as it goes; `each` gets every object or list on the
	 * way and the entry's position in it. The id of the line it ends on.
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
		void tick().then(() => {
			const el = root?.querySelector<HTMLElement>(
				`[data-outline="${CSS.escape(target)}"]`
			);
			if (!el) return;
			el.scrollIntoView({ block: 'center' });
			el.classList.remove('au-outline-flash');
			// Restarts the animation when the same line flashes again.
			void el.offsetWidth;
			el.classList.add('au-outline-flash');
		});
	}

	let query = $state('');
	/** What the search has found so far; renewed after each slice of it. */
	let found = $state.raw<Found>();
	let searching = $state(false);
	/** The match brought into view, by its place in `found.paths`. */
	let at = $state<number>();
	/** Lines that match, by id, for the shown matches. */
	/** The matches' paths: the same list while only the count moves on, so lines aren't marked again. */
	const paths = $derived(found?.paths);
	const matched = $derived(new Set(paths?.map((p) => walk(p)) ?? []));
	const current = $derived(
		at !== undefined && found?.paths[at] ? walk(found.paths[at]) : undefined
	);

	// Waits for typing to pause, then searches a slice at a time; typing on drops the search.
	$effect(() => {
		const q = query.trim();
		const doc = value;
		found = undefined;
		at = undefined;
		searching = false;
		if (!q) return;
		let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
			const search = new DocumentSearch(doc, q);
			searching = true;
			// The count after each slice; the matches, which the lines are marked from, at most four
			// times a second: marking them all after every slice tripled the search's time.
			let published = 0;
			const slice = () => {
				const done = search.run(performance.now() + 8);
				const now = performance.now();
				const first = at === undefined && search.found.paths.length > 0;
				if (done || first || now - published > 250) {
					published = now;
					found = {
						paths: search.found.paths.slice(),
						total: search.found.total
					};
				} else if (found?.total !== search.found.total)
					found = { paths: found?.paths ?? [], total: search.found.total };
				if (first) go(0);
				if (done) searching = false;
				else timer = setTimeout(slice);
			};
			slice();
		}, 150);
		return () => clearTimeout(timer);
	});
	/** A line's background: the match in view, another match, or none but on hover. */
	function tint(id: string) {
		if (id === current)
			return 'au-outline-current bg-accent-soft ring-2 ring-accent-solid';
		if (matched.has(id))
			return 'au-outline-match shadow-[inset_3px_0_0_var(--color-accent-solid)]';
		return 'hover:bg-subtle';
	}
	function go(i: number) {
		const n = found?.paths.length;
		if (!n) return;
		at = ((i % n) + n) % n;
		revealPath(found!.paths[at]);
		active = walk(found!.paths[at]);
	}
	function onsearchkey(e: KeyboardEvent) {
		if (e.key === 'Enter') go((at ?? -1) + (e.shiftKey ? -1 : 1));
		else if (e.key === 'Escape' && query) query = '';
		// Down from the box into the outline, at the match in view or where it was left.
		else if (e.key === 'ArrowDown') focusLine(current ?? tabStop);
		else return;
		e.preventDefault();
	}

	/**
	 * The line the keyboard is on: the outline's one tab stop, as in a file tree. Falls back to
	 * the first line when it's gone (closed away, or another document).
	 */
	let active = $state<string>();
	const tabStop = $derived(
		lines.some((l) => l.id === active) ? active : lines[0]?.id
	);
	function focusLine(id: string | undefined) {
		if (id === undefined) return;
		active = id;
		void tick().then(() => {
			const el = root?.querySelector<HTMLElement>(
				`[data-outline="${CSS.escape(id)}"]`
			);
			el?.focus({ preventScroll: true });
			el?.scrollIntoView({ block: 'nearest' });
		});
	}
	function onfocusin(e: FocusEvent) {
		const id = lineEl(e)?.dataset.outline;
		if (id !== undefined) active = id;
	}

	/** How far Page Up and Page Down move, in lines. */
	const PAGE = 20;
	/**
	 * Keys as a file tree takes them: Up and Down move, Right opens or steps into the first child,
	 * Left closes or steps out to the parent, Home and End go to the ends, Enter and Space open or
	 * close, Shift+F10 or the menu key opens the line's menu.
	 */
	function onkeydown(e: KeyboardEvent) {
		if (e.target instanceof HTMLInputElement) return;
		const i = lines.findIndex((l) => l.id === tabStop);
		const line = lines[i];
		if (!line) return;
		const branch = !('more' in line) && line.size > 0;
		const to = (j: number) =>
			focusLine(lines[Math.max(0, Math.min(lines.length - 1, j))]?.id);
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
				else if (branch) toggle(line.value as object);
				else if (full.has(line.id)) full.delete(line.id);
				else full.add(line.id);
				break;
			case 'ContextMenu':
			case 'F10': {
				if (e.key === 'F10' && !e.shiftKey) return;
				const el = lineEl(e);
				if (!el || 'more' in line) return;
				const r = el.getBoundingClientRect();
				menu = { x: r.left + 16, y: r.bottom, line, el };
				break;
			}
			default:
				return;
		}
		e.preventDefault();
	}
	const count = $derived.by(() => {
		if (!found) return '';
		if (!found.total)
			return searching
				? t('outline.searching', { n: '0' })
				: t('outline.noMatches');
		if (searching) return t('outline.searching', { n: String(found.total) });
		return t('outline.matchAt', {
			at: String((at ?? 0) + 1),
			n: String(found.total)
		});
	});

	/** A value that isn't an object or list, as JSON writes it. */
	function leafText(v: unknown) {
		if (v instanceof Date) return v.toISOString();
		if (v === undefined) return 'undefined';
		if (typeof v === 'bigint') return String(v);
		// JSON.stringify writes it as 0.
		if (Object.is(v, -0)) return '-0';
		// Undefined only for what JSON can't hold: a function, a symbol.
		return JSON.stringify(v) ?? typeof v;
	}
	/** Each kind of value in its own colour, so text, numbers and the rest tell apart at a glance. */
	function leafClass(v: unknown) {
		if (typeof v === 'string' || v instanceof Date)
			return 'au-outline-string text-emerald-700 dark:text-emerald-400';
		if (typeof v === 'number' || typeof v === 'bigint')
			return 'au-outline-number text-amber-700 dark:text-amber-300';
		if (typeof v === 'boolean')
			return 'au-outline-boolean text-violet-700 dark:text-violet-300';
		if (isBranch(v)) return 'au-outline-empty text-ink-soft';
		return 'au-outline-null text-ink-soft italic';
	}
	/** A name in an object, or a position in a list, which reads quieter. */
	const keyClass = (k: string | number) =>
		typeof k === 'number'
			? 'au-outline-index text-ink-soft'
			: 'au-outline-key text-accent-800 dark:text-accent-300';
</script>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="au-outline-search flex shrink-0 items-center gap-1 border-b border-line bg-surface px-2 py-1"
		role="search"
	>
		<input
			type="search"
			bind:value={query}
			onkeydown={onsearchkey}
			placeholder={t('outline.search')}
			aria-label={t('outline.search')}
			class="min-w-0 flex-1 rounded-md border border-line bg-surface px-2 py-0.5 text-xs"
		/>
		{#if query.trim()}
			<span
				class="shrink-0 text-xs text-ink-soft tabular-nums"
				aria-live="polite"
			>
				{count}
			</span>
			<button
				class="rounded p-1 text-ink-soft hover:bg-tint disabled:opacity-40"
				disabled={!found?.paths.length}
				aria-label={t('outline.previousMatch')}
				title={t('outline.previousMatchTitle')}
				onclick={() => go((at ?? 0) - 1)}
			>
				<IconChevronUp
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
			<button
				class="rounded p-1 text-ink-soft hover:bg-tint disabled:opacity-40"
				disabled={!found?.paths.length}
				aria-label={t('outline.nextMatch')}
				title={t('outline.nextMatchTitle')}
				onclick={() => go((at ?? -1) + 1)}
			>
				<IconChevronDown
					class="size-3.5"
					aria-hidden="true"
				/>
			</button>
		{/if}
	</div>
	<div class="min-h-0 flex-1 overflow-auto px-2 py-2">
		<!-- Each level indents by one guide's width; the guides are drawn as a background. -->
		<ul
			bind:this={root}
			class="au-outline font-mono text-xs leading-5"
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
							class="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-accent-line"
							role="treeitem"
							aria-selected={false}
							aria-level={line.depth + 1}
							tabindex={line.id === tabStop ? 0 : -1}
							data-outline={line.id}
							data-depth={line.depth}
						>
							<button
								class="ml-4 rounded px-1 text-accent hover:underline"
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
							class="au-outline-line flex items-baseline gap-1 rounded-sm px-1 outline-none focus-visible:ring-2 focus-visible:ring-accent-line {tint(
								line.id
							)}"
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
									class="flex min-w-0 items-baseline gap-1 text-left"
									tabindex={-1}
									onclick={() => toggle(line.value as object)}
								>
									<span
										class="inline-block w-3 shrink-0 text-center text-ink-soft transition-transform {line.opened
											? 'rotate-90'
											: ''}"
										aria-hidden="true"
									>
										›
									</span>
									{#if line.key !== undefined}
										<span class={keyClass(line.key)}>{line.key}</span>
									{/if}
									<span class="au-outline-count text-ink-soft">
										{Array.isArray(line.value)
											? `[${line.size}]`
											: `{${line.size}}`}
									</span>
								</button>
							{:else}
								<span class="inline-block w-3 shrink-0"></span>
								{#if line.key !== undefined}
									<!-- The colon by CSS: in the markup, the formatter would part it from the key. -->
									<span
										class="shrink-0 after:text-ink-soft after:content-[':'] {keyClass(
											line.key
										)}"
									>
										{line.key}
									</span>
								{/if}
								<!-- An empty object or list has nothing to open: a value of its own, `{}` or `[]`. -->
								{@const text = line.spelled ?? leafText(line.value)}
								{@const cut = text.length > LONG && !full.has(line.id)}
								<span
									class="au-outline-value min-w-0 wrap-anywhere {leafClass(
										line.value
									)}"
								>
									{cut ? `${text.slice(0, LONG)}…` : text}
									{#if text.length > LONG}
										<button
											class="font-sans text-accent hover:underline"
											tabindex={-1}
											onclick={() =>
												cut ? full.add(line.id) : full.delete(line.id)}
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
{#if menu}
	<ContextMenu
		x={menu.x}
		y={menu.y}
		items={menuItems}
		onclose={() => (menu = undefined)}
	/>
{/if}

<style>
	.au-outline-guides {
		--guide: 1rem;
		padding-left: calc(var(--depth) * var(--guide));
		background-image: repeating-linear-gradient(
			to right,
			transparent 0 0.4rem,
			var(--color-line-strong) 0.4rem calc(0.4rem + 1px),
			transparent calc(0.4rem + 1px) var(--guide)
		);
		background-size: calc(var(--depth) * var(--guide)) 100%;
		background-repeat: no-repeat;
	}
	/* The hovered block's guide, over the others. */
	.au-outline-lit {
		background-image:
			linear-gradient(var(--color-ink-soft), var(--color-ink-soft)),
			repeating-linear-gradient(
				to right,
				transparent 0 0.4rem,
				var(--color-line-strong) 0.4rem calc(0.4rem + 1px),
				transparent calc(0.4rem + 1px) var(--guide)
			);
		background-size:
			1px 100%,
			calc(var(--depth) * var(--guide)) 100%;
		background-position:
			calc(var(--lit) * var(--guide) + 0.4rem) 0,
			0 0;
	}
	.au-outline :global(.au-outline-flash) {
		animation: au-outline-flash 1.6s ease-out;
	}
	@keyframes au-outline-flash {
		from {
			background-color: color-mix(
				in oklab,
				var(--color-accent-500) 25%,
				transparent
			);
		}
	}
</style>
