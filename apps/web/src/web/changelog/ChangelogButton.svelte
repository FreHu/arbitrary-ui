<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
	import { safeHtml } from '@arbitrary-ui/viewer/render/safe-html';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import IconSparkles from '~icons/lucide/sparkles';
	import IconX from '~icons/lucide/x';
	import { load, save } from '@arbitrary-ui/core/input/storage';
	import {
		compareVersions,
		entriesAfter,
		isVersion,
		type ChangelogEntry
	} from './changelog';

	/**
	 * Shows the version in the status bar, the newest release, with a dot while there are changes
	 * the reader hasn't looked at. It opens a dialog listing them, those since the last look marked.
	 * A first visit has no old version to compare with: nothing is new then.
	 */
	let { entries }: { entries: ChangelogEntry[] } = $props();

	const SEEN = 'arbitrary-ui:changelog-seen';
	/** Returns the newest version this browser has shown, or null when it holds none. */
	const seenChangelog = () => {
		const v = load(SEEN);
		return v !== null && isVersion(v) ? v : null;
	};
	const markChangelogSeen = (v: string) => save(SEEN, v);

	const version = $derived(entries[0]?.version);
	let seen = $state<string | null>(null);
	/** Remembers what had been seen when the dialog opened, for marking what came since. */
	let since = $state<string | null>(null);
	let opened = $state(false);
	const unseen = $derived(entriesAfter(entries, seen).length > 0);
	const isNew = (e: ChangelogEntry) =>
		since !== null && compareVersions(e.version, since) > 0;

	onMount(() => {
		seen = seenChangelog();
		if (seen === null && version) {
			markChangelogSeen(version);
			seen = version;
		}
	});

	function open() {
		since = seen;
		opened = true;
		if (version) {
			markChangelogSeen(version);
			seen = version;
		}
	}

	const uid = $props.id();
	const html = (markdown: string) =>
		markdownHtml(markdown, {
			idPrefix: `${uid}-`,
			sanitize: (h) => safeHtml(h, { idPrefix: `${uid}-`, webImages: false })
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

{#if version}
	<button
		class="version"
		onclick={open}
		aria-label={unseen
			? t('changelog.openNew', { version })
			: t('changelog.open', { version })}
		use:tooltip={t('changelog.openTitle', { version })}
	>
		<IconSparkles aria-hidden="true" />
		<span class="number">{version}</span>
		{#if unseen}<span
				class="dot"
				aria-hidden="true"
			></span>{/if}
	</button>
{/if}

{#if opened}
	<dialog
		use:modal
		class="au-changelog modal dialog"
		aria-labelledby="{uid}-title"
		onclose={() => (opened = false)}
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
				aria-label={t('changelog.close')}
				use:tooltip={t('changelog.close')}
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
						{#if isNew(entry)}
							<span class="badge info">{t('changelog.newBadge')}</span>
						{/if}
					</h3>
					<div
						class="au-markdown entry-body"
						use:links
					>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- micromark's output of our own CHANGELOG.md, sanitized (safe-html.ts) -->
						{@html html(entry.markdown)}
					</div>
				</section>
			{/each}
		</div>
	</dialog>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.version {
			position: relative;
			display: inline-flex;
			flex-shrink: 0;
			align-items: center;
			gap: 0.375rem;
			margin-inline-start: auto;
			padding: 0.25rem 0.5rem;
			border-radius: var(--radius-md);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			font-variant-numeric: tabular-nums;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
		}
		/* Phones keep the icon and the dot: the search takes the width. */
		.number {
			display: none;
			@media (width >= 40rem) {
				display: inline;
			}
		}
		.dot {
			width: 0.5rem;
			height: 0.5rem;
			border-radius: 50%;
			background-color: var(--color-accent);
		}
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
	}
</style>
