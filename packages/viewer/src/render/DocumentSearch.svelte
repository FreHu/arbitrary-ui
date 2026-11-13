<script lang="ts">
	import { tooltip } from './tooltip';
	import FindBox from './FindBox.svelte';
	import FindResults from './FindResults.svelte';
	import { tick, untrack, type Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import IconSearch from '~icons/lucide/search';
	import { countFormatter } from './context';
	import type { DocSource } from './validate.worker';
	import { DocumentFind } from './document-find.svelte';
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
		stallMs,
		tools
	}: {
		/** More buttons for the document, on the opener's line before it. */
		tools?: Snippet;
		value: unknown;
		/** Text that parses to `value`, cheaper to hand to the worker (see DocSource). */
		source?: DocSource;
		onreveal: (path: Path) => void;
		/** How long a regular expression may hold the worker (see ValueSearch); for specs. */
		stallMs?: number;
	} = $props();

	const fmt = countFormatter();
	// svelte-ignore state_referenced_locally
	const find = new DocumentFind(stallMs);
	$effect(() => {
		const [v, src] = [value, source];
		untrack(() => find.setDocument(v, src));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => onreveal(c.path));
	});

	let open = $state(false);
	let box = $state<HTMLElement>();
	let opener = $state<HTMLButtonElement>();
	/** Its own, so two documents on a page each name their list. */
	const results = $props.id();
	let input = $state<HTMLInputElement>();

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
</script>

<svelte:window onkeydown={onwindowkey} />

<!-- The opener has a line of its own, so it covers nothing of the document. -->
<div
	bind:this={box}
	class="au-find-opener au-doc-tools flex justify-end gap-0.5 print:hidden"
>
	{@render tools?.()}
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
			<div class="flex min-h-0 flex-col p-1.5">
				<FindBox
					bind:query={find.query}
					bind:regex={find.regex}
					bind:input
					label={t('find.placeholder')}
					status={find.status(fmt)}
					busy={find.searching}
					problem={find.problem}
					canStep={!!find.found?.paths.length}
					onstep={(by) => find.step(by)}
					onescape={() => void close()}
					onclose={() => void close()}
					controls={find.found?.hits.length ? results : undefined}
				>
					{#snippet below()}
						<FindResults
							{find}
							id={results}
						/>
					{/snippet}
				</FindBox>
			</div>
		</div>
	</div>
{/if}
