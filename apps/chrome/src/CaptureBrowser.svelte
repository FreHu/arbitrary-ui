<script lang="ts">
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import {
		tooltip,
		whenCut
	} from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { untrack, type Snippet } from 'svelte';
	import IconExternalLink from '~icons/lucide/external-link';
	import {
		load as loadSetting,
		oneOf,
		save as saveSetting
	} from '@arbitrary-ui/core/input/storage';
	import {
		APP_URLS,
		sendToApp,
		type AppTarget
	} from '@arbitrary-ui/core/input/handoff';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import DisplaySettingsMenu from '@arbitrary-ui/viewer/render/DisplaySettingsMenu.svelte';
	import DocumentBars from '@arbitrary-ui/viewer/document/DocumentBars.svelte';
	import DocumentBody from '@arbitrary-ui/viewer/document/DocumentBody.svelte';
	import { ViewEdits } from '@arbitrary-ui/viewer/document/view-edits.svelte.ts';
	import { providePicks } from '@arbitrary-ui/viewer/render/picks.svelte.ts';
	import DocumentViews from '@arbitrary-ui/viewer/document/DocumentViews.svelte';
	import { isLog } from '@arbitrary-ui/core/infer/locate';
	import { spellingsOf } from '@arbitrary-ui/viewer/document/read';
	import { markdownCheck } from '@arbitrary-ui/viewer/render/markdown/markdown-check.svelte.ts';
	import { schemaLeftOut } from '@arbitrary-ui/core/input/schema-note';
	import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
	import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
	import ViewPicker from '@arbitrary-ui/viewer/render/ViewPicker.svelte';
	import { DOCUMENT_VIEWS, VIEW_KEY } from '@arbitrary-ui/viewer/render/views';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import { filterCaptures } from './capture-filter';
	import type { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import {
		lastPick,
		pick,
		readName,
		size,
		summarize,
		urlParts,
		type Capture,
		type Summary
	} from './capture';

	/**
	 * Lists the captured responses, newest first, with the one picked rendered below them: the side panel's
	 * and the DevTools panel's shared body. Ids must stay unique while it is mounted; a new page
	 * whose ids start over gets a new one ({#key}).
	 */
	let {
		captures,
		page,
		settings,
		settingsMenu = true,
		empty
	}: {
		captures: Capture[];
		/** Holds the inspected page's URL: requests to its own origin are listed without the host. */
		page?: string;
		/** Takes the reader's display settings, which the panel holds. */
		settings: DisplaySettings;
		/** Offers their menu among the buttons here; off where the panel offers it elsewhere (the side panel). */
		settingsMenu?: boolean;
		/** Renders while nothing is captured. */
		empty: Snippet;
	} = $props();

	/** Holds each capture parsed once, because responses can be megabytes. */
	// A cache, not state: `summaries` fills it while deriving.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const parsed = new Map<number, Summary>();
	/** Holds the words for a missing value the cache was read with: other words read every capture again. */
	let parsedWith = '';
	const summaries = $derived.by(() => {
		if (settings.missingText !== parsedWith) {
			parsed.clear();
			parsedWith = settings.missingText;
		}
		const verdict = (text: string, name?: string) =>
			markdownCheck.verdict(text, name);
		// A copy handed out, not state: the derived makes a new one each time.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const all = new Map(parsed);
		for (const c of captures) {
			if (parsed.has(c.id)) continue;
			const s = summarize(c, { missing: settings.missing }, verdict);
			all.set(c.id, s);
			// A long markdown text still being timed is read again once the verdict is in.
			if (!s.checking) parsed.set(c.id, s);
		}
		return all;
	});
	/** Holds the block picked on the page last: one picked after the user chose in the list opens. */
	const lastPicked = $derived(lastPick(captures));
	/**
	 * Set once the user picks in the list; until then the newest list is shown as responses arrive.
	 * A block picked on the page afterwards clears it.
	 */
	let picked = $derived.by((): number | undefined => {
		void lastPicked;
		return undefined;
	});
	const chosen = $derived(picked ?? pick(captures, summaries)?.id);

	/** Holds the words the URL (or method) must all contain, any case or accent: `orders get` finds GET …/orders. */
	let query = $state('');
	const listed = $derived(filterCaptures(captures, query));

	const current = $derived(captures.find((c) => c.id === chosen));
	const summary = $derived(current && summaries.get(current.id));
	const format = $derived(settings.formatOrBrowser);
	/** Holds the picked response's options: the capture's own as its aui file, over the text's comments. */
	const options = $derived(
		documentOptions({
			aui: summary?.auiOptions && { file: summary.auiOptions },
			comments: summary?.read.comments,
			schema: summary?.read.schema,
			language: settings.language
		})
	);
	/** Tells that the schema the response names isn't applied: the panel loads none. */
	const schemaLeft = $derived(
		current
			&& schemaLeftOut(
				{ name: current.name, text: current.text },
				{},
				{ alone: true }
			)
	);
	/** Holds how the picked response shows, in the panel's display settings. */
	const documentSettings = $derived<ViewerSettings>({
		auiOptions: options.auiOptions,
		schemaOptions: options.schemaOptions,
		schema: summary?.read.schema,
		format,
		paging: settings.paging,
		theme: settings.themeCss,
		css: '',
		language: settings.language
	});

	providePicks(untrack(() => settings).picks);
	/** Holds what the reader chose in the response's view, for as long as it is the one picked. */
	const edits = $derived.by(() => {
		void chosen;
		return new ViewEdits();
	});

	/** Holds how the picked response is shown, as a pane of the web app shows a document. */
	let view = $state(oneOf(loadSetting(VIEW_KEY), DOCUMENT_VIEWS, 'preview'));
	$effect(() => saveSetting(VIEW_KEY, view));

	/**
	 * Tells whether the extension is loaded unpacked: the developer's own copy, which may open "Open in app" in a dev server on
	 * this machine. Everyone else's goes to the deployed app, with no choice to show.
	 */
	let developing = $state(false);
	if (typeof chrome !== 'undefined' && chrome.management)
		inBackground(
			chrome.management
				.getSelf()
				.then((self) => (developing = self.installType === 'development'))
		);
	/** Holds where "Open in app" goes: the deployed app, or a dev server on this machine. */
	let chosenTarget = $state<AppTarget>(
		oneOf(loadSetting('arbitrary-ui:app-target'), ['local', 'web'], 'web')
	);
	$effect(() => saveSetting('arbitrary-ui:app-target', chosenTarget));
	const appTarget = $derived<AppTarget>(developing ? chosenTarget : 'web');

	const btn = 'tool-button compact action';

	/**
	 * Opens the captured text in a tab of its own, as a blob URL: the browser's JSON viewer (with its
	 * pretty-print toggle) takes over from there.
	 */
	function openAsText(c: Capture) {
		const type = c.text.trimStart().match(/^[[{]/)
			? 'application/json'
			: 'text/plain';
		const url = URL.createObjectURL(new Blob([c.text], { type }));
		window.open(url, '_blank');
		// The new tab has read it by then; until revoked the blob stays in memory.
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
	}

	function what(c: Capture): string {
		const s = summaries.get(c.id);
		if (s?.error) return t('extension.unreadable');
		if (s?.positional) return t('extension.positional');
		if (s?.text) return t('common.text');
		return s?.rows
			? t('extension.items', { count: s.rows })
			: t('common.object');
	}
</script>

{#if captures.length}
	<input
		type="search"
		bind:value={query}
		placeholder={t('extension.filter')}
		aria-label={t('extension.filter')}
		class="form-control filter"
	/>
	<!-- A list, not a <select>: the native popup draws outside the panel. -->
	<ul
		class="captures"
		aria-label={t('extension.captured')}
	>
		{#each listed as c (c.id)}
			{const u = $derived(
				c.label
					? {
							lead: '',
							name: c.label,
							query: ''
						}
					: urlParts(c.url, page)
			)}
			<li>
				<button
					class={[
						'capture',
						{
							chosen: c.id === chosen,
							positional: summaries.get(c.id)?.positional
						}
					]}
					aria-current={c.id === chosen}
					{@attach tooltip(() => c.tooltip ?? c.url)}
					onclick={() => (picked = c.id)}
				>
					<span class="request-method">
						{c.method}
					</span>
					<span class="lead">{u.lead}</span>
					<span class="name">
						{u.name}{u.query}
					</span>
					<span class="request-size">
						{what(c)} · {size(c.text)}{#if c.count > 1}<span
								class="times"
								{@attach tooltip(() =>
									t('extension.loadedTimes', { count: c.count })
								)}
							>
								×{c.count}
							</span>{/if}{#if c.status >= 400}<span class="status">
								{c.status}
							</span>{/if}
					</span>
				</button>
			</li>
		{:else}
			<li class="no-match">{t('extension.noMatch')}</li>
		{/each}
	</ul>
	{#if current}
		<!-- The response as captured, for when the rendering isn't what's needed. -->
		<!-- Wraps: a side panel is narrower than its buttons. -->
		<div class="actions">
			<span
				class="address"
				{@attach whenCut()}
			>
				{current.method}
				{current.url}
			</span>
			<ViewPicker
				bind:view
				class={btn}
			/>
			{#if settingsMenu}
				<DisplaySettingsMenu
					{settings}
					class={btn}
				/>
			{/if}
			<button
				class="{btn} opener"
				onclick={() =>
					sendToApp(appTarget, current.text, current.url, readName(current))}
				{@attach tooltip(() =>
					t('extension.openInAppTitle', {
						url: APP_URLS[appTarget]
					})
				)}
			>
				{t('extension.openInApp')}
				<IconExternalLink
					class="icon"
					aria-hidden="true"
				/>
			</button>
			{#if developing}
				<!-- Only the developer sees it, so it stays out of the translations. -->
				<select
					bind:value={chosenTarget}
					class={btn}
					aria-label="Which app to open it in"
				>
					<option value="web">Web</option>
					<option value="local">Local dev</option>
				</select>
			{/if}
			<button
				class="{btn} opener"
				onclick={() => openAsText(current)}
				{@attach tooltip(() => t('extension.openAsTextTitle'))}
			>
				{t('extension.openAsText')}
				<IconExternalLink
					class="icon"
					aria-hidden="true"
				/>
			</button>
			<button
				class={btn}
				onclick={(e) => {
					copyText(current.text, e.currentTarget);
				}}
			>
				{t('common.copy')}
			</button>
		</div>
	{/if}
	{#if summary && !summary.checking && current}
		<!-- The document layer every host shows a document through: its strips, then its views. -->
		<DocumentBars
			read={summary.read}
			{format}
			{schemaLeft}
		>
			{#snippet notices()}
				{#if summary?.note}
					<p
						class="banner note"
						role="status"
					>
						{summary?.note}
					</p>
				{/if}
			{/snippet}
		</DocumentBars>
		{#key current.id}
			<DocumentBody
				read={summary.read}
				text={current.text}
				class="captured-document"
			>
				<DocumentViews
					value={summary.read.value}
					settings={documentSettings}
					{view}
					log={isLog(summary.read.format)}
					tables={summary.read.tables}
					source={summary.read.source}
					text={summary.read.text}
					duplicates={summary.read.duplicates}
					spellings={spellingsOf(summary.read)}
					keyNotes={current.notes}
					choices={edits.choices}
					webMedia={settings.webMedia}
				/>
			</DocumentBody>
		{/key}
	{/if}
{:else}
	{@render empty()}
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.filter {
			margin-bottom: -0.5rem;
			background-color: transparent;
		}
		.captures {
			max-height: 11rem;
			overflow-y: auto;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.capture {
			display: flex;
			width: 100%;
			min-width: 0;
			align-items: baseline;
			gap: 0.375rem;
			padding: 0.25rem 0.5rem;
			text-align: left;
			&.chosen {
				background-color: var(--color-accent-soft);
			}
			&.positional {
				opacity: 0.6;
			}
			@media (hover: hover) {
				&:not(.chosen):hover {
					background-color: var(--color-tint);
				}
			}
		}
		.lead,
		.name,
		.address {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.lead {
			color: var(--color-muted);
		}
		.name {
			max-width: 60%;
			flex-shrink: 0;
			font-weight: var(--weight-medium);
		}
		.times,
		.status {
			margin-left: 0.25rem;
		}
		.times {
			color: var(--color-muted);
		}
		.status {
			color: var(--color-bad);
		}
		.no-match {
			padding: 0.25rem 0.5rem;
			color: var(--color-muted);
		}
		.actions {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.375rem 0.5rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
		}
		.actions :global(.action) {
			flex-shrink: 0;
		}
		.address {
			flex: 1 1 10rem;
			min-width: 0;
			color: var(--color-muted);
		}
		.opener {
			display: inline-flex;
			align-items: center;
			gap: 0.25rem;
		}
		.opener :global(.icon) {
			width: 0.75rem;
			height: 0.75rem;
		}
		/* The outline and the structure fill a height (DocumentViews): the structure's boxes are laid
		   out on a surface that pans. */
		:global(.captured-document) {
			--au-viewer-height: 75vh;
		}
		:global(.captured-document > .pane-root) {
			min-height: 16rem;
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
		}
	}
</style>
