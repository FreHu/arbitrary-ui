<script lang="ts">
	import { inBackground, startInBackground } from './in-background';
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
		tools,
		opener: hasOpener = true,
		opens
	}: {
		/** More buttons for the document, in the corner before the opener. */
		tools?: Snippet;
		/** Its own button in the corner; off where the host shows one (and opens it with `opens`). */
		opener?: boolean;
		/** Each new one opens the search. */
		opens?: { seq: number };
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

	// Only one asked for after it mounted: a document shown again keeps the host's last ask.
	let asked = untrack(() => opens?.seq);
	$effect(() => {
		const seq = opens?.seq;
		if (seq === undefined || seq === asked) return;
		asked = seq;
		untrack(() => inBackground(show()));
	});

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
			class="code-tool opener"
			class:open
			onclick={startInBackground(show)}
			aria-label={t('find.open')}
			use:tooltip={t('find.openTitle')}
		>
			<IconSearch
				class="icon"
				aria-hidden="true"
			/>
		</button>
	{/if}
</div>
<!-- Open, the search has no height of its own: it lies over the document's top corner below
     the corner's buttons, and stays there as the document scrolls. A sibling of the document,
     not inside the buttons' box, as sticky holds only within its parent. -->
{#if open}
	<div
		class="au-find find screen-only"
		class:below-corner={hasOpener || tools}
	>
		<div
			class="find-panel panel"
			role="search"
		>
			<div class="inner">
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
					onescape={() => inBackground(close())}
					onclose={() => inBackground(close())}
					ondown={() =>
						// Into the list, as a menu's arrow does.
						(input?.getRootNode() as Document | ShadowRoot | undefined)
							?.getElementById(results)
							?.querySelector<HTMLElement>('.au-find-current, .au-find-hit')
							?.focus()}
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

<style>
	@layer reset, base, components;
	@layer components {
		.opener.open {
			visibility: hidden;
		}
		/* No height of its own: the panel hangs over the document's top, below the first of the
		   corner's buttons (filling the window) where it has them, which stays in reach. */
		.find {
			position: sticky;
			top: 0;
			z-index: 40;
			display: flex;
			height: 0;
			align-items: flex-start;
			justify-content: flex-end;
			&.below-corner {
				top: 1.25rem;
			}
		}
		.panel {
			width: min(32rem, 100%);
		}
		.inner {
			display: flex;
			min-height: 0;
			flex-direction: column;
			padding: 0.375rem;
		}
	}
</style>
