<script
	lang="ts"
	module
>
	import {
		markdownHeadings,
		type MarkdownDoc
	} from '@arbitrary-ui/core/infer/markdown';
	import { titleIndex } from '@arbitrary-ui/core/infer/markdown-sections';

	/** Sets how many headings past the title a document needs before it gets an outline: two read at a glance. */
	const AT_LEAST = 3;
	/** Sets the entry count past which the outline has a box to filter them. */
	const FILTER_FROM = 10;

	/** Picks the headings an outline lists, by their place in `markdownHeadings`: all but the title. */
	export function contentsOf(doc: MarkdownDoc): number[] {
		const headings = markdownHeadings(doc);
		const title = titleIndex(headings);
		return headings.flatMap((_, i) => (i === title ? [] : [i]));
	}

	export const hasContents = (doc: MarkdownDoc) =>
		contentsOf(doc).length >= AT_LEAST;

	/** The reader closed the outline beside the text: it stays closed for the next document. */
	let closed = $state(false);
</script>

<script lang="ts">
	import IconChevronRight from '~icons/lucide/chevron-right';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import HeadingList from './HeadingList.svelte';
	import { pathAttr, settings } from './context';
	import { goTo } from './links';
	import { shadowOf } from './shadow';

	/**
	 * Shows a markdown document's outline, part of the document: "On this page" beside the text when
	 * there is room, a "Contents" that opens above it when there isn't. It marks the section being
	 * read as the text scrolls and goes to a heading on a click. It lists the two levels under the
	 * title, the second only in the section being read, and every heading once filtered.
	 */
	let {
		doc,
		root,
		wide
	}: {
		doc: MarkdownDoc;
		/** Points at the rendered document, holding the headings. */
		root: HTMLElement;
		/** Puts the outline beside the text, else above it. */
		wide: boolean;
	} = $props();

	const s = settings();
	const headings = $derived(markdownHeadings(doc));
	const all = $derived(contentsOf(doc));
	const top = $derived(Math.min(...all.map((i) => headings[i].level)));
	/** Holds the listed levels' headings; deeper ones are found by filtering. */
	const candidates = $derived(all.filter((i) => headings[i].level <= top + 1));
	/** Finds each heading's section at the top level, by its place: the nearest top-level heading up to it. */
	const topOf = $derived.by(() => {
		const out: number[] = [];
		let last = -1;
		const listed = new Set(all);
		headings.forEach((h, i) => {
			if (listed.has(i) && h.level === top) last = i;
			out.push(last);
		});
		return out;
	});

	/** Holds the heading whose section is being read, by its place in `headings`. */
	let reading = $state(-1);
	/** Finds the listed entry for it: itself, or the heading it sits under. */
	const marked = $derived.by(() => {
		const listed = new Set(candidates);
		for (let i = reading; i >= 0; i--) if (listed.has(i)) return i;
		return -1;
	});
	const listed = $derived(
		candidates.filter(
			(i) =>
				headings[i].level === top || (marked >= 0 && topOf[i] === topOf[marked])
		)
	);

	/** Finds the element a heading renders as, by its place among its block's elements. */
	function headingElement(i: number): HTMLElement | undefined {
		const h = headings[i];
		const box = root.querySelector(`[data-block="${h.block}"] .au-markdown`);
		if (!box) return undefined;
		const parts = [...box.children].filter(
			(el) => !el.matches('section[data-footnotes]')
		);
		const el = parts[h.part];
		if (el?.matches('h1,h2,h3,h4,h5,h6')) return el as HTMLElement;
		// The text's own HTML numbers the elements differently: the block's nth heading.
		const nth = headings.filter((o, j) => j < i && o.block === h.block).length;
		return parts.filter((p) => p.matches('h1,h2,h3,h4,h5,h6'))[nth] as
			HTMLElement | undefined;
	}

	/** Finds the nearest box the document scrolls in; undefined when it's the window. */
	function scrollerOf(el: HTMLElement): HTMLElement | undefined {
		let at: Element | null = el.parentElement;
		while (at) {
			if (at === document.documentElement || at === document.body) return;
			if (/auto|scroll|overlay/.test(getComputedStyle(at).overflowY))
				return at as HTMLElement;
			at = at.parentElement ?? shadowOf(at)?.host ?? null;
		}
		return undefined;
	}

	let height = $state<number>();

	// Tracks the section being read: the last heading above a line a quarter down the visible text, or
	// the last on screen once the text is scrolled to its end.
	$effect(() => {
		void headings;
		const scroller = scrollerOf(root);
		let elements: (HTMLElement | undefined)[] = [];
		const elementAt = (i: number) => {
			if (!elements[i]?.isConnected) elements[i] = headingElement(i);
			return elements[i];
		};
		let frame = 0;
		const update = () => {
			frame = 0;
			const box = scroller
				? scroller.getBoundingClientRect()
				: { top: 0, bottom: innerHeight };
			height = box.bottom - Math.max(0, box.top);
			const line = Math.max(0, box.top) + Math.min(96, height / 4);
			let at = -1;
			for (let i = 0; i < headings.length; i++) {
				const el = elementAt(i);
				if (!el) continue;
				if (el.getBoundingClientRect().top > line) break;
				at = i;
			}
			const page = scroller ?? document.documentElement;
			const scrolls = page.scrollHeight > page.clientHeight + 2;
			if (
				scrolls
				&& page.scrollTop + page.clientHeight >= page.scrollHeight - 2
			)
				for (let i = at + 1; i < headings.length; i++) {
					const top = elementAt(i)?.getBoundingClientRect().top;
					if (top !== undefined && top < box.bottom) at = i;
				}
			reading = at;
		};
		const onscroll = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};
		const target = scroller ?? window;
		target.addEventListener('scroll', onscroll, { passive: true });
		window.addEventListener('resize', onscroll);
		elements = [];
		update();
		return () => {
			cancelAnimationFrame(frame);
			target.removeEventListener('scroll', onscroll);
			window.removeEventListener('resize', onscroll);
		};
	});

	function pick(i: number) {
		const el = headingElement(i);
		if (!el) return;
		goTo(el);
		reading = i;
	}

	const pathOf = (i: number) =>
		pathAttr(s, ['blocks', headings[i].block, 'text', headings[i].part]);
</script>

{#snippet list(label: string)}
	<HeadingList
		{headings}
		{listed}
		all={candidates.length >= FILTER_FROM ? all : candidates}
		current={marked}
		filterable={candidates.length >= FILTER_FROM}
		{pathOf}
		onpick={pick}
		{label}
	/>
{/snippet}

{#if wide}
	<nav
		class="au-contents contents wide"
		aria-label={t('document.onThisPage')}
		style:--contents-height={height ? `${height}px` : undefined}
	>
		<button
			class="toggle"
			aria-expanded={!closed}
			onclick={() => (closed = !closed)}
		>
			<IconChevronRight
				class="chevron line-icon {closed ? '' : 'open'}"
				aria-hidden="true"
			/>
			{t('document.onThisPage')}
		</button>
		{#if !closed}{@render list(t('document.onThisPage'))}{/if}
	</nav>
{:else}
	<details class="au-contents contents narrow">
		<summary class="toggle">
			<IconChevronRight
				class="chevron line-icon"
				aria-hidden="true"
			/>
			{t('document.contents')}
		</summary>
		{@render list(t('document.contents'))}
	</details>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.contents {
			font-size: var(--text-sm);
		}
		.wide {
			position: sticky;
			top: 0;
			display: flex;
			max-height: var(--contents-height, 100vh);
			min-width: 0;
			flex-direction: column;
			align-self: start;
			padding-block: 0.25rem;
			:global(.au-heading-list) {
				max-height: none;
				flex: 1 1 auto;
			}
		}
		/* Its line centred in the 24px it's pressed by; the chevron on the line's capitals. */
		.toggle {
			display: flex;
			min-height: 1.5rem;
			flex-wrap: wrap;
			align-content: center;
			align-items: baseline;
			gap: 0.375rem;
			margin-bottom: 0.375rem;
			font-weight: 600;
			color: var(--color-ink);
			cursor: pointer;
		}
		.toggle :global(.chevron) {
			color: var(--color-ink-soft);
			transition: rotate 0.15s;
		}
		.toggle :global(.chevron.open) {
			rotate: 90deg;
		}
		/* Folded, as tall as a tool button (1.625rem, border included), so it sits in a row of them. */
		.narrow {
			max-width: 80ch;
			border: 1px solid var(--color-line);
			border-radius: 0.375rem;
			padding: 0 0.625rem;
			.toggle {
				min-height: calc(1.625rem - 2px);
				margin-bottom: 0;
				list-style: none;
				&::-webkit-details-marker {
					display: none;
				}
			}
			&[open] {
				padding-bottom: 0.375rem;
			}
			&[open] .toggle {
				margin-bottom: 0.375rem;
			}
			&[open] :global(.chevron) {
				rotate: 90deg;
			}
			:global(.au-heading-list) {
				max-height: 50vh;
			}
		}
		@media print {
			.contents {
				display: none;
			}
		}
	}
</style>
