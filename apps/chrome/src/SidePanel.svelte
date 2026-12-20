<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import {
		inBackground,
		startInBackground
	} from '@arbitrary-ui/viewer/render/in-background';
	import { untrack } from 'svelte';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import {
		DOCUMENT_ID,
		documentCapture,
		pageCaptures,
		EVERY_SITE,
		siteName,
		sitePattern,
		urlParts,
		WATCH_PORT,
		watchKey,
		withRelayed,
		withRelayedMissed,
		type Capture,
		type Missed,
		type PanelMessage,
		type RelayMessage
	} from './capture';
	import CaptureBrowser from './CaptureBrowser.svelte';
	import ChangelogDialog from '@arbitrary-ui/viewer/changelog/ChangelogDialog.svelte';
	import { WHATS_NEW_AFTER } from '@arbitrary-ui/core/changelog/whats-new';
	import { WhatsNew } from './whats-new.svelte';

	/** Holds the reader's display settings, the same as in the web app: its menu is in CaptureBrowser. */
	const settings = new DisplaySettings();
	settings.apply();
	// Before rendering, so the panel doesn't draw once in the old language.
	$effect.pre(() => useLanguage(settings.language));

	/** Shows What's new once after an update; its setting sits among the display settings. */
	const whatsNew = new WhatsNew();
	inBackground(whatsNew.start());
	const AFTER_LABELS = {
		major: 'changelog.afterMajor',
		minor: 'changelog.afterMinor',
		patch: 'changelog.afterPatch',
		never: 'changelog.afterNever'
	} as const;

	let tabId = $state<number>();
	let page = $state<string>();
	let captures = $state.raw<Capture[]>([]);
	/** Holds the JSON the page loaded before this panel watched it: listed, its bodies never read. */
	let missed = $state.raw<Missed[]>([]);
	/** Gives why one in the missed list wasn't captured, as it says beside it. */
	const WHY = {
		before: 'extension.missedBefore',
		tooLarge: 'extension.missedTooLarge',
		notText: 'extension.missedNotText'
	} as const;
	/**
	 * The tab can't be read: the person hasn't clicked the toolbar button on it and its site isn't
	 * granted, or it is a page of the browser's own.
	 */
	let noAccess = $state(false);
	/** The page was under way when its scripts started: what it loaded before isn't listed. */
	let late = $state(false);
	/** The page waits for a click on a block, after "Show in Arbitrary UI…" in its right-click menu. */
	let picking = $state(false);
	/** This page's site is granted for good, by itself or with every site. */
	let siteOn = $state(false);
	let everyOn = $state(false);
	const site = $derived(sitePattern(page));
	const host = $derived(siteName(page));

	async function readGrants() {
		everyOn = await chrome.permissions.contains({ origins: EVERY_SITE });
		const s = sitePattern(page);
		siteOn = !!s && (await chrome.permissions.contains({ origins: [s] }));
	}

	/** The browser asks the person; only from their click. */
	async function grant(origins: string[]) {
		await chrome.permissions.request({ origins }).catch(() => false);
		await readGrants();
	}

	async function revoke(origins: string[]) {
		await chrome.permissions.remove({ origins }).catch(() => false);
		await readGrants();
	}

	const registeredFor = async (pattern: string) =>
		(await chrome.scripting.getRegisteredContentScripts()).some((s) =>
			s.matches?.includes(pattern)
		);

	/**
	 * A tab that is only lent can't be read from a reload's first response: its scripts go in after
	 * the page has started. So the browser asks for the site, and the tab reloads once the scripts
	 * are registered for it (background.js does that when the grant lands).
	 */
	async function captureFromStart() {
		const pattern = site;
		const tab = tabId;
		if (!pattern || tab === undefined) return;
		// Asked first, while the click still counts as the person's gesture.
		const ok = await chrome.permissions
			.request({ origins: [pattern] })
			.catch(() => false);
		await readGrants();
		if (!ok) return;
		for (let i = 0; i < 40 && !(await registeredFor(pattern)); i++)
			await new Promise((r) => setTimeout(r, 50));
		await chrome.tabs.reload(tab);
	}

	/**
	 * Puts the page scripts into a tab that has none: one lent by a click on the toolbar button, or
	 * one of a granted site that was open before. False where the extension may not.
	 */
	async function putIn(tab: number): Promise<boolean> {
		try {
			const target = { tabId: tab };
			await chrome.scripting.executeScript({ target, files: ['relay.js'] });
			await chrome.scripting.executeScript({
				target,
				files: ['hook.js'],
				world: 'MAIN'
			});
			return true;
		} catch {
			return false;
		}
	}

	/** `sidepanel.html?tab=12` watches tab 12 instead of the active one, e.g. when opened as a tab. */
	const fixedTab =
		Number(new URLSearchParams(location.search).get('tab')) || undefined;

	/** Each connection starts the list afresh: relay.js numbers a new page's captures from 0 again. */
	let loads = $state(0);
	let port: chrome.runtime.Port | undefined;
	/** The tab is between pages: the new one may not be there to read yet. */
	let loading = false;
	let retries = 0;
	const RETRY_MS = 150;
	const MAX_RETRIES = 40;

	/**
	 * Tries again shortly while the tab loads: a lent tab's new page gets its scripts as soon as
	 * it is there, without waiting for it to finish (or for another click on the button).
	 */
	function retryWhileLoading(tab: number): boolean {
		if (!loading || retries >= MAX_RETRIES) return false;
		retries++;
		setTimeout(() => {
			if (loading && !port && tabId === tab) watch();
		}, RETRY_MS);
		return true;
	}

	/**
	 * Watches the tab: relay.js has the page read bodies from now on, sends what it holds, then
	 * each new one. The flag in session storage has a reload read them from its first response.
	 */
	function watch(mayPutIn = true) {
		port?.disconnect();
		port = undefined;
		loads++;
		captures = [];
		missed = [];
		picking = false;
		if (tabId === undefined) return;
		const tab = tabId;
		inBackground(chrome.storage.session.set({ [watchKey(tab)]: true }));
		let greeted = false;
		const p = chrome.tabs.connect(tab, { name: WATCH_PORT });
		port = p;
		p.onMessage.addListener((msg) => {
			const m = msg as RelayMessage;
			if (m.type === 'hello') {
				greeted = true;
				noAccess = false;
				page = m.page;
				missed = m.missed;
				late = m.late;
				picking = m.picking;
				inBackground(readGrants());
			} else if (m.type === 'picking') picking = m.on;
			else if (m.type === 'capture')
				// A repeat comes back with the same id and a higher count, as the newest entry.
				captures = withRelayed(captures, m.capture);
			else if (m.type === 'document') {
				// The tab shows a file, not a page: listed like a response when it is data.
				const own = documentCapture(m.document);
				if (own) captures = withRelayed(captures, own);
			} else if (m.type === 'scripts')
				// What a server-rendered page wrote into itself: its JSON-LD, its state, its fetches.
				captures = pageCaptures(m.scripts).reduce(withRelayed, captures);
			else missed = withRelayedMissed(missed, m.missed);
		});
		p.onDisconnect.addListener(() => {
			void chrome.runtime.lastError;
			if (port !== p) return;
			port = undefined;
			// Answered, then gone: the page is navigating; the next one is tried for, and onUpdated
			// reconnects when it has loaded.
			if (greeted) {
				retryWhileLoading(tab);
				return;
			}
			// Never answered: the page has no scripts of ours. Put them in, where that is allowed.
			// Mid-load a refusal isn't final: the old page is going and the new one isn't there.
			if (!mayPutIn) {
				if (!retryWhileLoading(tab)) noAccess = !loading;
				return;
			}
			inBackground(
				putIn(tab).then((ok) => {
					if (port || tabId !== tab) return;
					if (ok) watch(false);
					else if (!retryWhileLoading(tab)) noAccess = !loading;
				})
			);
		});
	}

	function unwatch() {
		if (tabId !== undefined)
			inBackground(chrome.storage.session.remove(watchKey(tabId)));
	}

	async function load() {
		unwatch();
		tabId =
			fixedTab
			?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
				?.id;
		watch();
	}

	$effect(() => {
		// Its own state changes mustn't run this again.
		untrack(() => inBackground(load()));
		const onActivated = () => {
			if (fixedTab === undefined) inBackground(load());
		};
		// Loading: the old page's relay.js goes. Complete: the new one is there for sure.
		const onUpdated = (id: number, change: { status?: string }) => {
			if (id !== tabId) return;
			if (change.status === 'loading') {
				loading = true;
				retries = 0;
				watch();
			} else if (change.status === 'complete') {
				loading = false;
				if (!port) watch();
			}
		};
		// The person clicked the toolbar button with the panel open: the tab may be read now.
		const onMessage = (msg: unknown) => {
			if ((msg as PanelMessage | undefined)?.type === 'lent')
				inBackground(load());
			return undefined;
		};
		const onGrants = () => inBackground(readGrants());
		chrome.tabs.onActivated.addListener(onActivated);
		chrome.tabs.onUpdated.addListener(onUpdated);
		chrome.runtime.onMessage.addListener(onMessage);
		chrome.permissions.onAdded.addListener(onGrants);
		chrome.permissions.onRemoved.addListener(onGrants);
		addEventListener('pagehide', unwatch);
		return () => {
			chrome.tabs.onActivated.removeListener(onActivated);
			chrome.tabs.onUpdated.removeListener(onUpdated);
			chrome.runtime.onMessage.removeListener(onMessage);
			chrome.permissions.onAdded.removeListener(onGrants);
			chrome.permissions.onRemoved.removeListener(onGrants);
			removeEventListener('pagehide', unwatch);
			port?.disconnect();
			unwatch();
		};
	});
</script>

{#snippet reload()}
	<button
		class="tool-button compact action start"
		use:tooltip={t('extension.reloadToCaptureTitle')}
		onclick={() => tabId !== undefined && void chrome.tabs.reload(tabId)}
	>
		{t('extension.reloadToCapture')}
	</button>
{/snippet}

<div class="panel-page">
	<!-- Which pages the extension reads: this tab since the click, this site always, every site. -->
	<div class="box access">
		{#if noAccess}
			<span class="note">{t('extension.noAccess')}</span>
		{:else if page !== undefined && !siteOn}
			<div class="row">
				<span class="note grows">{t('extension.thisTab')}</span>
				{#if site}
					<button
						class="tool-button compact action start"
						use:tooltip={t('extension.captureFromStartTitle', { site: host })}
						onclick={() => inBackground(captureFromStart())}
					>
						{t('extension.reloadToCapture')}
					</button>
				{/if}
			</div>
		{:else if siteOn && !everyOn && site}
			<div class="row">
				<span class="note grows truncate">
					{t('extension.alwaysOnFor', { site: host })}
				</span>
				<button
					class="tool-button compact action"
					use:tooltip={t('extension.turnOffTitle', { site: host })}
					onclick={() => site && void revoke([site])}
				>
					{t('extension.turnOff')}
				</button>
			</div>
		{/if}
		<label
			class="check-label every-site"
			use:tooltip={t('extension.everySiteTitle')}
		>
			<input
				type="checkbox"
				checked={everyOn}
				onchange={startInBackground(async (e) => {
					const box = e.currentTarget;
					// Asked first, while the click still counts as the person's gesture.
					await (box.checked ? grant(EVERY_SITE) : revoke(EVERY_SITE));
					box.checked = everyOn;
				})}
			/>
			{t('extension.everySite')}
		</label>
	</div>
	{#if picking}
		<p
			class="box picking"
			role="status"
		>
			{t('extension.picking')}
		</p>
	{/if}
	<!-- Not on a tab that shows a file: the file is all it loaded, and it is listed. -->
	{#if !noAccess && siteOn && late && !missed.length && !captures.some((c) => c.id === DOCUMENT_ID)}
		<div class="box row">
			<span class="note grows">
				{t('extension.loadedBefore')}
			</span>
			{@render reload()}
		</div>
	{/if}
	{#if missed.length}
		<div class="box missed">
			<div class="row">
				<details class="grows">
					<summary class="note">
						{t(
							missed.some((m) => m.why)
								? 'extension.notCaptured'
								: 'extension.missed',
							{
								n: formatCount(missed.length, settings.format.locale),
								count: missed.length
							}
						)}
					</summary>
					<ul class="missed-list">
						{#each missed as m (`${m.method} ${m.url}`)}
							{const u = $derived(urlParts(m.url, page))}
							<li
								class="missed-item"
								use:tooltip={m.url}
							>
								<span class="request-method">
									{m.method}
								</span>
								<span class="truncate">{u.name}{u.query}</span>
								{#if missed.some((x) => x.why)}
									<span class="note">{t(WHY[m.why ?? 'before'])}</span>
								{/if}
								<span class="request-size">
									{m.size === undefined
										? ''
										: formatBytes(m.size)}{#if m.count > 1}
										×{m.count}{/if}
								</span>
							</li>
						{/each}
					</ul>
				</details>
				{@render reload()}
			</div>
		</div>
	{/if}
	{#key loads}
		<CaptureBrowser
			{captures}
			{page}
			{settings}
		>
			{#snippet hostSettings()}
				<fieldset class="section">
					<legend class="section-title caps-title">
						{t('changelog.section')}
					</legend>
					<label class="field small-label">
						{t('changelog.afterUpdate')}
						<select
							bind:value={whatsNew.after}
							class="form-control"
						>
							{#each WHATS_NEW_AFTER as after (after)}
								<option value={after}>{t(AFTER_LABELS[after])}</option>
							{/each}
						</select>
					</label>
				</fieldset>
			{/snippet}
			{#snippet empty()}
				{#if !missed.length && !noAccess && !picking}
					<p class="empty">{t('extension.noCaptures')}</p>
				{/if}
			{/snippet}
		</CaptureBrowser>
	{/key}
</div>
{#if whatsNew.entries.length}
	<ChangelogDialog
		entries={whatsNew.entries}
		since={null}
		onclose={() => whatsNew.close()}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.action {
			flex-shrink: 0;
		}
		.start {
			align-self: flex-start;
		}
		.box {
			padding: 0.5rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
		}
		.access,
		.missed {
			display: flex;
			flex-direction: column;
		}
		.access {
			gap: 0.375rem;
		}
		.missed {
			gap: 0.25rem;
		}
		.row {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.note {
			color: var(--color-ink-soft);
		}
		/* Asks for the person's next click, on the page: it stands out from the notes. */
		.picking {
			margin: 0;
			border-color: var(--color-accent);
		}
		.grows {
			min-width: 0;
			flex-grow: 1;
		}
		.truncate {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.every-site {
			align-self: flex-start;
			gap: 0.375rem;
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
		}
		summary {
			cursor: pointer;
		}
		.missed-list {
			display: flex;
			flex-direction: column;
			gap: 0.125rem;
			margin-top: 0.25rem;
		}
		.missed-item {
			display: flex;
			align-items: baseline;
			gap: 0.375rem;
		}
		.empty {
			color: var(--color-muted);
		}
	}
</style>
