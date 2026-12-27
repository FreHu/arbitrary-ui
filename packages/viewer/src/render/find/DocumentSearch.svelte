<script lang="ts">
	import { inBackground, startInBackground } from '../in-background';
	import { tooltip } from '../tooltip.svelte.ts';
	import DocumentFindBox from './DocumentFindBox.svelte';
	import FindResults from './FindResults.svelte';
	import { tick, untrack, type Snippet } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import IconSearch from '~icons/lucide/search';
	import { countFormatter } from '../context';
	import type { DocSource } from '../doc-source';
	import { DocumentFind, type FindScope } from './document-find.svelte';
	import { findList } from './find-list.svelte';
	import { focusedNear, focusLost, keyboardAt, rootOf } from '../shadow';
	import { composing } from '../typing';

	/**
	 * Searches every value of the document, wherever it sits: each value found is listed
	 * with where it is, and choosing one brings it into view. Ctrl+F (⌘F) opens it while the
	 * preview has focus, or nothing does; pressed again in the box, the browser's own find opens.
	 */
	let {
		value,
		source,
		scope,
		masks,
		onreveal,
		onfind,
		stallMs,
		tools,
		opener: hasOpener = true,
		opens
	}: {
		/** Adds more buttons for the document, in the corner before the opener. */
		tools?: Snippet;
		/** Shows its own button in the corner; off where the host shows one (and opens it with `opens`). */
		opener?: boolean;
		/** Each new one opens the search. */
		opens?: { seq: number };
		value: unknown;
		/** Holds text that parses to `value`, cheaper to hand to the worker (see DocSource). */
		source?: DocSource;
		/** Holds the part of the document `value` is, where it is one: matches are named by their paths in the document (FindScope). */
		scope?: FindScope;
		/** Tells whether masks cover any of its values (Searchable). */
		masks?: () => boolean;
		onreveal: (path: Path, occurrence: number) => void;
		/** Hands over the find it runs, for the preview to mark its words. */
		onfind?: (find: DocumentFind) => void;
		/** Sets how long a regular expression may hold the worker (see ValueSearch); for specs. */
		stallMs?: number;
	} = $props();

	const fmt = countFormatter();
	// svelte-ignore state_referenced_locally
	const find = new DocumentFind(stallMs);
	$effect(() => onfind?.(find));
	$effect(() => {
		const [v, src, sc, m] = [value, source, scope, masks];
		untrack(() => find.setDocument(v, sc ? undefined : src, sc, m));
	});
	$effect(() => {
		const c = find.current;
		if (c) untrack(() => onreveal(c.path, c.occurrence));
	});

	let open = $state(false);
	let box = $state<HTMLElement>();
	let opener = $state<HTMLButtonElement>();
	/** Holds its own id, so two documents on a page each name their list. */
	const results = $props.id();
	let input = $state<HTMLInputElement>();

	/** Remembers where the keyboard was before the search opened, to go back to when it closes. */
	let before: HTMLElement | undefined;

	async function show() {
		if (!open) before = box && keyboardAt(box);
		open = true;
		await tick();
		input?.focus();
		input?.select();
	}

	async function close() {
		open = false;
		await tick();
		// Focus was in the search, gone with it.
		if (!box || focusLost(box))
			(before?.isConnected ? before : opener)?.focus({ preventScroll: true });
		before = undefined;
	}

	// Responds only to an ask made after it mounted: a document shown again keeps the host's last ask.
	let asked = untrack(() => opens?.seq);
	$effect(() => {
		const seq = opens?.seq;
		if (seq === undefined || seq === asked) return;
		asked = seq;
		untrack(() => inBackground(show()));
	});

	/** Opens the search on Ctrl+F for this preview: focus in it, or on nothing and this the page's first preview. */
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
		inBackground(show());
	}
</script>

<svelte:window onkeydown={onwindowkey} />

<!-- Without buttons, a hidden box that only tells which preview this is. -->
<div
	bind:this={box}
	class={[
		'au-find-opener screen-only',
		(hasOpener || tools) && 'au-doc-tools corner-tools'
	]}
	hidden={!hasOpener && !tools}
>
	{@render tools?.()}
	{#if hasOpener}
		<button
			bind:this={opener}
			class={['code-tool opener', { open }]}
			onclick={startInBackground(show)}
			aria-label={t('find.open')}
			{@attach tooltip(() => t('find.openTitle'))}
		>
			<IconSearch
				class="icon"
				aria-hidden="true"
			/>
		</button>
	{/if}
</div>
<!-- Open, the search has no height of its own: it lies over the line of buttons it opened from,
     and stays at the top as the document scrolls. A sibling of the document, not inside the
     buttons' box, as sticky holds only within its parent. -->
{#if open}
	<div class="au-find find screen-only">
		<!-- Esc closes it from anywhere in it, the list of matches too. -->
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class="find-panel panel"
			role="search"
			onkeydown={(e) => {
				if (composing(e) || e.key !== 'Escape' || e.defaultPrevented) return;
				e.preventDefault();
				inBackground(close());
			}}
		>
			<div class="inner">
				<DocumentFindBox
					{find}
					bind:input
					label={t('find.placeholder')}
					count={fmt}
					stoppable
					onescape={() => inBackground(close())}
					onclose={() => inBackground(close())}
					ondown={findList.shown
						? () =>
								// Into the list, as a menu's arrow does.
								(input && rootOf(input))
									?.getElementById(results)
									?.querySelector<HTMLElement>('.au-find-current, .au-find-hit')
									?.focus()
						: undefined}
					controls={findList.shown && find.found?.hits.length
						? results
						: undefined}
					list={{
						shown: findList.shown,
						toggle: () => (findList.shown = !findList.shown)
					}}
				>
					{#snippet below()}
						<FindResults
							{find}
							id={results}
						/>
					{/snippet}
				</DocumentFindBox>
			</div>
		</div>
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.opener.open {
			visibility: hidden;
		}
		/* No height of its own: the bar lies over the line of buttons it opened from, as a table's
		   search lies over its toolbar, until it closes. Over the corner's buttons where the
		   document has them. A host with its own line of buttons says where: --au-find-over, how
		   far that line reaches above the viewer, for the bar to move up over it; --au-find-row,
		   how tall the line is, for the bar to sit in its middle; --au-find-top, where it stays as
		   the page scrolls. About a row tall, so it stops short of what the document shows under
		   its toolbar (a table's headings). */
		.find {
			position: sticky;
			top: var(--au-find-top, 0px);
			z-index: 40;
			display: flex;
			height: 0;
			/* Up over the host's line, and the same back below, so what follows doesn't move. */
			margin-top: calc(-1 * var(--au-find-over, 0px));
			margin-bottom: var(--au-find-over, 0px);
			align-items: flex-start;
			justify-content: flex-end;
		}
		.panel {
			width: min(32rem, 100%);
		}
		.inner {
			display: flex;
			min-height: var(--au-find-row, 0px);
			flex-direction: column;
			justify-content: center;
			padding: 0.125rem 0.25rem;
		}
	}
</style>
