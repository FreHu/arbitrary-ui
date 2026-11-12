<script lang="ts">
	import { tooltip } from './tooltip';
	import { tick, untrack } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { keyLabel } from '@arbitrary-ui/core/infer/keys';
	import type { ValueHit } from '@arbitrary-ui/core/infer/value-search';
	import IconSearch from '~icons/lucide/search';
	import IconX from '~icons/lucide/x';
	import { countFormatter, hintAt, settings } from './context';
	import type { DocSource } from './validate.worker';
	import { ValueSearch } from './value-search.svelte';
	import { focusedNear } from './shadow';

	/**
	 * A search over every value of the document, wherever it sits: each value found is listed
	 * with where it is, and choosing one brings it into view. Ctrl+F (⌘F) opens it while the
	 * preview has focus, or nothing does; pressed again in the box, the browser's own find opens.
	 */
	let {
		value,
		source,
		onreveal,
		stallMs
	}: {
		value: unknown;
		/** Text that parses to `value`, cheaper to hand to the worker (see DocSource). */
		source?: DocSource;
		onreveal: (path: Path) => void;
		/** How long a regular expression may hold the worker (see ValueSearch); for specs. */
		stallMs?: number;
	} = $props();

	const s = settings();
	const fmt = countFormatter();
	// svelte-ignore state_referenced_locally
	const search = new ValueSearch(stallMs);
	$effect(() => () => search.destroy());
	$effect(() => {
		const [v, src] = [value, source];
		untrack(() => search.setDocument(v, src));
	});

	let open = $state(false);
	let query = $state('');
	let regex = $state(false);
	/** The hit last chosen, by its place in the list. */
	let at = $state<number>();
	let box = $state<HTMLElement>();
	let opener = $state<HTMLButtonElement>();
	/** Its own, so two documents on a page each name their list. */
	const results = $props.id();
	let input = $state<HTMLInputElement>();
	let list = $state<HTMLElement>();

	$effect(() => {
		const q = { text: query, regex };
		const on = open;
		// The search's own state isn't this effect's to follow: its replies would start it over.
		untrack(() => {
			at = undefined;
			if (!on || !q.text.trim()) search.stop();
			else search.search(q);
		});
	});

	/** Where the keyboard was before the search opened, to go back to when it closes. */
	let before: HTMLElement | undefined;

	async function show() {
		const was = box && focusedNear(box);
		if (!open)
			before =
				was instanceof HTMLElement && was !== document.body ? was : undefined;
		open = true;
		await tick();
		input?.focus();
		input?.select();
	}

	async function close() {
		open = false;
		await tick();
		// Focus was in the search, gone with it.
		const now = box && focusedNear(box);
		if (!now || now === document.body)
			(before?.isConnected ? before : opener)?.focus({ preventScroll: true });
		before = undefined;
	}

	/** Ctrl+F for this preview: focus in it, or on nothing and this the page's first preview. */
	function onwindowkey(e: KeyboardEvent) {
		if (e.key.toLowerCase() !== 'f' || !(e.ctrlKey || e.metaKey)) return;
		if (e.altKey || e.shiftKey || !box) return;
		// Again from the box: the browser's own find, for the words around the values.
		const focused = focusedNear(box);
		if (focused === input) return;
		const root = box.closest('.au-root');
		const mine =
			focused && focused !== document.body
				? !!root?.contains(focused)
				: document.querySelector('.au-root') === root;
		if (!mine) return;
		e.preventDefault();
		void show();
	}

	function go(i: number) {
		const n = search.hits.length;
		if (!n) return;
		at = ((i % n) + n) % n;
		onreveal(search.hits[at].path);
		void tick().then(() =>
			list
				?.querySelector(`[data-hit="${at}"]`)
				?.scrollIntoView({ block: 'nearest' })
		);
	}

	function onkey(e: KeyboardEvent) {
		const step = e.shiftKey ? -1 : 1;
		// The first Enter goes to the first hit, the first Shift+Enter to the last.
		if (e.key === 'Enter') go(at === undefined ? Math.min(step, 0) : at + step);
		else if (e.key === 'Escape') void close();
		else return;
		e.preventDefault();
	}

	/** Where a value is, as the preview names it: labels for fields, positions for list items. */
	function where(path: Path): string {
		if (!path.length) return t('find.wholeDocument');
		return path
			.map((p, i) =>
				typeof p === 'number'
					? t('find.item', { n: fmt(p + 1) })
					: keyLabel(p, s.format, hintAt(s, path.slice(0, i + 1))?.label)
			)
			.join(' › ');
	}

	/** A hit's text cut into plain and matched runs. */
	function runs({ text, ranges }: ValueHit) {
		const out: { text: string; match: boolean }[] = [];
		let from = 0;
		for (const [a, b] of ranges) {
			if (a > from) out.push({ text: text.slice(from, a), match: false });
			out.push({ text: text.slice(a, b), match: true });
			from = b;
		}
		if (from < text.length) out.push({ text: text.slice(from), match: false });
		return out;
	}

	const status = $derived.by(() => {
		const n = fmt(search.total);
		if (search.searching) return t('find.searching', { n });
		if (!search.total) return t('find.noMatches');
		if (at !== undefined) return t('find.matchAt', { at: fmt(at + 1), n });
		return search.total > search.hits.length
			? t('find.countListed', {
					count: search.total,
					n,
					listed: fmt(search.hits.length)
				})
			: t('find.count', { count: search.total, n });
	});
</script>

<svelte:window onkeydown={onwindowkey} />

<!-- The opener has a line of its own, so it covers nothing of the document. -->
<div
	bind:this={box}
	class="au-find-opener flex justify-end print:hidden"
>
	<button
		bind:this={opener}
		class="rounded-md p-1 text-muted hover:bg-tint hover:text-ink-soft {open
			? 'invisible'
			: ''}"
		onclick={show}
		aria-label={t('find.open')}
		use:tooltip={t('find.openTitle')}
	>
		<IconSearch
			class="size-3.5"
			aria-hidden="true"
		/>
	</button>
</div>
<!-- Open, the search has no height of its own: it lies over the document's top corner below
     the opener's line, and stays there as the document scrolls. A sibling of the document,
     not inside the opener's line, as sticky holds only within its parent. -->
{#if open}
	<div
		class="au-find sticky top-0 z-40 flex h-0 items-start justify-end print:hidden"
	>
		<div
			class="flex max-h-[min(24rem,60vh)] w-[min(32rem,100%)] flex-col rounded-md border border-line bg-surface text-sm shadow-lg"
			role="search"
		>
			<div class="flex items-center gap-1 p-1.5">
				<div
					class="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-accent-solid bg-surface pl-2"
				>
					<IconSearch
						class="size-3.5 shrink-0 text-muted"
						aria-hidden="true"
					/>
					<input
						type="search"
						bind:this={input}
						bind:value={query}
						onkeydown={onkey}
						placeholder={t('find.placeholder')}
						aria-label={t('find.placeholder')}
						aria-controls={query.trim() && search.hits.length
							? results
							: undefined}
						class="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
					/>
					<button
						class="mr-0.5 rounded px-1.5 py-0.5 font-mono text-xs {regex
							? 'bg-accent-soft text-ink ring-1 ring-accent-solid'
							: 'text-muted hover:bg-tint'}"
						aria-pressed={regex}
						aria-label={t('find.regex')}
						use:tooltip={t('find.regexTitle')}
						onclick={() => {
							regex = !regex;
							input?.focus();
						}}
					>
						.*
					</button>
				</div>
				<button
					class="rounded p-1.5 text-muted hover:bg-tint hover:text-ink-soft"
					onclick={() => void close()}
					aria-label={t('find.close')}
					use:tooltip={t('find.close')}
				>
					<IconX
						class="size-3.5"
						aria-hidden="true"
					/>
				</button>
			</div>
			{#if query.trim()}
				<p
					class="px-2.5 pb-1 text-xs text-muted tabular-nums"
					aria-live="polite"
					aria-busy={search.searching}
				>
					{status}
				</p>
				{#if search.problem}
					<p
						class="px-2.5 pb-1.5 text-xs text-bad"
						role="alert"
					>
						{t(search.problem === 'slow' ? 'find.slow' : 'find.invalid')}
					</p>
				{/if}
				{#if search.hits.length}
					<ul
						id={results}
						bind:this={list}
						class="min-h-0 overflow-y-auto border-t border-line py-1"
						aria-label={t('find.results')}
					>
						{#each search.hits as hit, i (i)}
							<li>
								<button
									class="au-find-hit block w-full px-2.5 py-1 text-left {i
									=== at
										? 'au-find-current bg-accent-soft'
										: 'hover:bg-subtle'}"
									data-hit={i}
									aria-current={i === at ? 'true' : undefined}
									onclick={() => go(i)}
								>
									<span class="block truncate text-xs text-muted">
										{where(hit.path)}
									</span>
									<span class="block truncate">
										{#if hit.cutStart}…{/if}{#each runs(hit) as r, j (j)}{#if r.match}<mark
													class="bg-transparent font-semibold text-ink underline decoration-accent-solid decoration-2 underline-offset-2"
												>
													{r.text}
												</mark>{:else}{r.text}{/if}{/each}{#if hit.cutEnd}…{/if}
									</span>
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</div>
	</div>
{/if}
