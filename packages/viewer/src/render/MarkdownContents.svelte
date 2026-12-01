<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import {
		contentsLists,
		contentsOf,
		type PlacedHeading
	} from './markdown-contents';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import HeadingList from './HeadingList.svelte';
	import { pathAttr, settings } from './context';
	import { goTo, scrollerOf } from './links';

	/**
	 * Shows a markdown document's outline, part of the document: "On this page" beside the text when
	 * there is room, a "Contents" that opens above it when there isn't. It marks the section being
	 * read as the text scrolls and goes to a heading on a click. It lists the title, then the two
	 * levels under it, the second only in the section being read, and every heading once filtered.
	 * The headings of the markdown files it embeds are listed in their places.
	 */
	let {
		headings,
		root,
		rootOf,
		pathOf: placeOf,
		wide
	}: {
		headings: PlacedHeading[];
		/** Points at the rendered document, holding the headings. */
		root: HTMLElement;
		/** Finds the rendered file an embed shows, by the embed's block. */
		rootOf: (embed: number) => HTMLElement | undefined;
		/** Gives where a heading's element is in the document. */
		pathOf: (h: PlacedHeading) => Path;
		/** Puts the outline beside the text, else above it. */
		wide: boolean;
	} = $props();

	const s = settings();
	const all = $derived(contentsOf(headings));

	/** Holds the heading whose section is being read, by its place in `headings`. */
	let reading = $state(-1);
	const lists = $derived(contentsLists(headings, all, reading));

	/** Finds the element a heading renders as, by its place among its block's elements. */
	function headingElement(i: number): HTMLElement | undefined {
		const h = headings[i];
		const file = h.embed === undefined ? root : rootOf(h.embed);
		// The file's own blocks: an embedded file's sit inside one of the document's.
		const box = file?.querySelector(
			`:scope > .body > [data-block="${h.block}"] .au-markdown`
		);
		if (!box) return undefined;
		const parts = [...box.children].filter(
			(el) => !el.matches('section[data-footnotes]')
		);
		const el = parts[h.part];
		if (el?.matches('h1,h2,h3,h4,h5,h6')) return el as HTMLElement;
		// The text's own HTML numbers the elements differently: the block's nth heading.
		const nth = headings.filter(
			(o, j) => j < i && o.embed === h.embed && o.block === h.block
		).length;
		return parts.filter((p) => p.matches('h1,h2,h3,h4,h5,h6'))[nth] as
			HTMLElement | undefined;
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

	/** Holds the narrow layout's folding box, which stays at the top while the page scrolls. */
	let folding = $state<HTMLDetailsElement>();

	function pick(i: number) {
		const el = headingElement(i);
		if (!el) return;
		// Folded again, the box takes one line; the page then moves back by what it covers.
		if (folding) folding.open = false;
		goTo(el);
		if (folding) {
			const covered =
				folding.getBoundingClientRect().bottom
				+ 8
				- el.getBoundingClientRect().top;
			if (covered > 0) (scrollerOf(el) ?? window).scrollBy({ top: -covered });
		}
		reading = i;
	}

	const pathOf = (i: number) => pathAttr(s, placeOf(headings[i]));
</script>

{#snippet list(label: string)}
	<HeadingList
		{headings}
		listed={lists.listed}
		all={lists.searched}
		current={lists.marked}
		title={lists.title}
		filterable={lists.filterable}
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
		<!-- The headings alone: beside the text they need no caption to say what they are. -->
		{@render list(t('document.onThisPage'))}
	</nav>
{:else}
	<details
		bind:this={folding}
		class="au-contents contents narrow"
	>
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
		/* Its line centered in the 24px it's pressed by; the chevron on the line's capitals. */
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
		/* Folded, as tall as a tool button (1.625rem, border included), so it sits in a row of them.
		   At the top while the page scrolls, as the outline beside a wider page does, on the page's
		   own color so the text under it doesn't show through; under the corner tools. */
		.narrow {
			position: sticky;
			top: 0;
			z-index: 4;
			background-color: var(--color-canvas);
			/* The scroller's own padding above it, where the text would show through. */
			box-shadow: 0 -0.75rem 0 var(--color-canvas);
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
