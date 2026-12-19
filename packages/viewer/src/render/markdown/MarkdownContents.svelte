<script lang="ts">
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { titleIndex } from '@arbitrary-ui/core/infer/markdown/markdown-sections';
	import {
		contentsOf,
		dashHeadings,
		headingElement,
		type PlacedHeading
	} from './markdown-contents';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import HeadingRail from './HeadingRail.svelte';
	import { pathAttr, settings } from '../context';
	import { goTo, scrollerOf } from '../links';

	/**
	 * Shows a markdown document's outline, part of the document: a rail of dashes at the page's end,
	 * one for each top-level heading where the page draws it, which lists every heading when pointed
	 * at or pressed (HeadingRail). It marks the section being read as the text scrolls and goes to a
	 * heading on a click. The headings of the markdown files it embeds are listed in their places.
	 */
	let {
		headings,
		root,
		rootOf,
		pathOf: placeOf
	}: {
		headings: PlacedHeading[];
		/** Points at the rendered document, holding the headings. */
		root: HTMLElement;
		/** Finds the rendered file an embed shows, by the embed's block. */
		rootOf: (embed: number) => HTMLElement | undefined;
		/** Gives where a heading's element is in the document. */
		pathOf: (h: PlacedHeading) => Path;
	} = $props();

	const s = settings();
	const all = $derived(contentsOf(headings));
	const title = $derived(titleIndex(headings));
	const listed = $derived(title >= 0 ? [title, ...all] : all);
	const dashed = $derived(dashHeadings(headings, all));

	/** Holds the heading whose section is being read, by its place in `headings`. */
	let reading = $state(-1);
	/** Holds where each dash's heading sits in the page, from 0 to 1, by its place in `dashed`. */
	let places = $state<number[]>([]);
	const dashes = $derived(
		dashed.map((heading, i) => ({ heading, at: places[i] ?? 0 }))
	);

	const elementOf = (i: number) => headingElement(headings, i, root, rootOf);

	let height = $state<number>();

	// Tracks the section being read: the last heading above a line a quarter down the visible text, or
	// the last on screen once the text is scrolled to its end. Places the dashes as the page lays out.
	$effect(() => {
		void headings;
		const marks = dashed;
		const scroller = scrollerOf(root);
		// Compared with what was placed last without reading the state: the effect would run again on it.
		let placed: number[] = [];
		let elements: (HTMLElement | undefined)[] = [];
		const elementAt = (i: number) => {
			if (!elements[i]?.isConnected) elements[i] = elementOf(i);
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
			const doc = root.getBoundingClientRect();
			const next = marks.map((i) => {
				const el = elementAt(i);
				if (!el || !doc.height) return 0;
				const y = el.getBoundingClientRect().top - doc.top;
				return Math.max(0, Math.min(1, y / doc.height));
			});
			if (next.some((p, i) => p !== placed[i])) places = placed = next;
		};
		const onscroll = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};
		const target = scroller ?? window;
		target.addEventListener('scroll', onscroll, { passive: true });
		window.addEventListener('resize', onscroll);
		// The page grows as images load and blocks draw: the dashes move with their headings.
		const grows = new ResizeObserver(onscroll);
		grows.observe(root);
		elements = [];
		update();
		return () => {
			cancelAnimationFrame(frame);
			grows.disconnect();
			target.removeEventListener('scroll', onscroll);
			window.removeEventListener('resize', onscroll);
		};
	});

	function pick(i: number) {
		const el = elementOf(i);
		if (!el) return;
		goTo(el);
		reading = i;
	}

	const pathOf = (i: number) => pathAttr(s, placeOf(headings[i]));
</script>

<nav
	class="au-contents contents"
	aria-label={t('document.onThisPage')}
	style:--contents-height={height ? `${height}px` : undefined}
>
	<HeadingRail
		{headings}
		{dashes}
		{listed}
		current={reading}
		{title}
		{pathOf}
		onpick={pick}
		label={t('document.onThisPage')}
	/>
</nav>

<style>
	@layer reset, base, components;
	@layer components {
		/* At the page's end, as tall as what shows of it, staying there while the text scrolls; below
		   the document's buttons in the top corner (.corner-tools: a 1.5rem button 0.25rem down, or
		   more stacked, which MarkdownDocument counts into --au-rail-top). */
		.contents {
			position: sticky;
			top: 0;
			box-sizing: border-box;
			height: var(--contents-height, 100vh);
			padding-top: var(--au-rail-top, 2.25rem);
			align-self: start;
		}
		@media print {
			.contents {
				display: none;
			}
		}
	}
</style>
