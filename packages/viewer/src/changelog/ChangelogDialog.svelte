<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { safeHtml } from '../render/markdown/safe-html';
	import { tooltip } from '../render/tooltip.svelte.ts';
	import IconX from '~icons/lucide/x';
	import {
		entriesAfter,
		shiftReleaseHeadings,
		type ChangelogEntry
	} from '@arbitrary-ui/core/changelog/changelog';

	/**
	 * Lists released versions' changes in a dialog, those after `since` marked new. The web app's
	 * What's new tile opens it with every version; VS Code and the browser extension open it after an
	 * update with the versions since the one last seen (core's `changelog/whats-new.ts`).
	 */
	let {
		entries,
		since,
		onclose
	}: {
		entries: ChangelogEntry[];
		/** Holds the version seen before this look; null marks nothing new. */
		since: string | null;
		onclose: () => void;
	} = $props();

	const fresh = $derived(new Set(entriesAfter(entries, since)));

	const uid = $props.id();
	// A version's parts (### Web app) and subsections (#### Tables) sit below its own h3 heading.
	const html = (markdown: string) =>
		markdownHtml(shiftReleaseHeadings(markdown), {
			idPrefix: `${uid}-`,
			sanitize: (h) =>
				safeHtml(h, { idPrefix: `${uid}-`, webImages: () => false })
		});

	/** Puts the dialog in the top layer, above sticky headers and a maximized table; Esc closes it. */
	function modal(node: HTMLDialogElement) {
		node.showModal();
	}

	/** A link leaves the app for where it points, as a link in markdown does. */
	function links(node: HTMLElement) {
		for (const a of node.querySelectorAll('a[href]')) {
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noreferrer noopener');
		}
	}
</script>

<dialog
	{@attach modal}
	class="au-changelog modal dialog"
	aria-labelledby="{uid}-title"
	{onclose}
>
	<header class="head">
		<h2
			id="{uid}-title"
			class="title"
		>
			{t('changelog.title')}
		</h2>
		<button
			class="icon-button"
			onclick={(e) => e.currentTarget.closest('dialog')?.close()}
			aria-label={t('common.close')}
			{@attach tooltip(() => t('common.close'))}
		>
			<IconX aria-hidden="true" />
		</button>
	</header>
	<div class="entries">
		{#each entries as entry (entry.version)}
			<section class="entry">
				<h3 class="entry-date">
					{entry.version}
					<span class="released">{entry.date}</span>
					{#if fresh.has(entry)}
						<span class="badge info">{t('changelog.newBadge')}</span>
					{/if}
				</h3>
				<div
					class="au-markdown entry-body"
					{@attach links}
				>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output of our own CHANGELOG.md, sanitized (safe-html.ts) -->
					{@html html(entry.markdown)}
				</div>
			</section>
		{/each}
	</div>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.dialog {
			width: min(36rem, calc(100vw - 2rem));
			max-height: min(40rem, calc(100vh - 2rem));
			padding: 0;
			&[open] {
				display: flex;
				flex-direction: column;
			}
		}
		.head {
			display: flex;
			flex-shrink: 0;
			align-items: center;
			justify-content: space-between;
			padding: 0.75rem 1rem;
			border-bottom: 1px solid var(--color-line);
		}
		.title {
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 600;
		}
		.entries {
			overflow-y: auto;
			padding: 0.5rem 1rem 1rem;
			overscroll-behavior: contain;
		}
		.entry {
			padding-top: 0.75rem;
		}
		.entry-date {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			margin-bottom: 0.25rem;
			font-weight: 600;
			font-variant-numeric: tabular-nums;
		}
		.released {
			font-weight: 400;
			color: var(--color-muted);
		}
		.entry-body {
			color: var(--color-ink-soft);
		}
		/* A version's parts: small labels over their lines, not headings as large as the version's. */
		.entry-body :global(h4) {
			margin: 0.75rem 0 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 600;
			color: var(--color-muted);
		}
		.entry-body :global(h5) {
			margin: 0.5rem 0 0.25rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 600;
			color: var(--color-ink-soft);
		}
	}
</style>
