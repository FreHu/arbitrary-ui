<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { headingAnchors } from '@arbitrary-ui/core/infer/markdown/heading-anchors';
	import {
		contentsTree,
		headingElement,
		type ContentsNode,
		type PlacedHeading
	} from './markdown-contents';
	import { goTo } from '../links';

	/**
	 * Shows the table of contents a markdown file asks for in its text (`[[_TOC_]]`, `[TOC]`,
	 * `[[toc]]`), where it asks: the headings under the title, nested by level, each a link to its
	 * heading's anchor as GitHub names it.
	 */
	let {
		headings,
		root,
		rootOf
	}: {
		headings: PlacedHeading[];
		/** Points at the rendered document, holding the headings. */
		root: HTMLElement;
		/** Finds the rendered file an embed shows, by the embed's block. */
		rootOf: (embed: number) => HTMLElement | undefined;
	} = $props();

	const tree = $derived(contentsTree(headings));
	const anchors = $derived(headingAnchors(headings.map((h) => h.text)));

	function go(e: MouseEvent, i: number) {
		const el = headingElement(headings, i, root, rootOf);
		if (!el) return;
		e.preventDefault();
		goTo(el);
	}
</script>

{#snippet list(nodes: ContentsNode[])}
	<ul>
		{#each nodes as node (node.i)}
			<li>
				<a
					href={`#${anchors[node.i]}`}
					onclick={(e) => go(e, node.i)}
				>
					{headings[node.i].text}
				</a>
				{#if node.under.length}{@render list(node.under)}{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if tree.length}
	<nav
		class="au-markdown-toc toc"
		aria-label={t('document.contents')}
	>
		{@render list(tree)}
	</nav>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.toc {
			max-width: 80ch;
		}
		ul {
			margin: 0;
			padding-left: 1.25rem;
			list-style: disc;
		}
		li {
			margin-block: 0.125rem;
		}
	}
</style>
