<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { untrack } from 'svelte';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatBytes } from '@arbitrary-ui/core/infer/values';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import {
		DOCUMENT_ID,
		documentCapture,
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

	/** The reader's display settings, as the web app has them: its menu is in CaptureBrowser. */
	const settings = new DisplaySettings();
	settings.apply();
	// Before rendering, so the panel doesn't draw once in the old language.
	$effect.pre(() => useLanguage(settings.language));

	let tabId = $state<number>();
	let page = $state<string>();
	let captures = $state.raw<Capture[]>([]);
	/** JSON the page loaded before this panel watched it: listed, its bodies never read. */
	let missed = $state.raw<Missed[]>([]);
	/**
	 * The tab can't be read: the person hasn't clicked the toolbar button on it and its site isn't
	 * granted, or it is a page of the browser's own.
	 */
	let noAccess = $state(false);
	/** The page was under way when its scripts started: what it loaded before isn't listed. */
	let late = $state(false);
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
	 * While the tab loads, tries again shortly: a lent tab's new page gets its scripts as soon as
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
		if (tabId === undefined) return;
		const tab = tabId;
		void chrome.storage.session.set({ [watchKey(tab)]: true });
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
				void readGrants();
			} else if (m.type === 'capture')
				// A repeat comes back with the same id and a higher count, as the newest entry.
				captures = withRelayed(captures, m.capture);
			else if (m.type === 'document') {
				// The tab shows a file, not a page: listed like a response when it is data.
				const own = documentCapture(m.document);
				if (own) captures = withRelayed(captures, own);
			} else missed = withRelayedMissed(missed, m.missed);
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
			void putIn(tab).then((ok) => {
				if (port || tabId !== tab) return;
				if (ok) watch(false);
				else if (!retryWhileLoading(tab)) noAccess = !loading;
			});
		});
	}

	function unwatch() {
		if (tabId !== undefined)
			void chrome.storage.session.remove(watchKey(tabId));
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
		untrack(() => void load());
		const onActivated = () => {
			if (fixedTab === undefined) void load();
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
			if ((msg as PanelMessage | undefined)?.type === 'lent') void load();
			return undefined;
		};
		const onGrants = () => void readGrants();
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
		class="shrink-0 self-start rounded-md border border-line px-2 py-0.5 text-ink-soft hover:bg-tint"
		use:tooltip={t('extension.reloadToCaptureTitle')}
		onclick={() => tabId !== undefined && void chrome.tabs.reload(tabId)}
	>
		{t('extension.reloadToCapture')}
	</button>
{/snippet}

<div class="flex min-h-screen flex-col gap-3 p-3 text-sm">
	<!-- Which pages the extension reads: this tab since the click, this site always, every site. -->
	<div class="flex flex-col gap-1.5 rounded-md border border-line p-2">
		{#if noAccess}
			<span class="text-ink-soft">{t('extension.noAccess')}</span>
		{:else if page !== undefined && !siteOn}
			<div class="flex items-center gap-2">
				<span class="min-w-0 grow text-ink-soft">{t('extension.thisTab')}</span>
				{#if site}
					<button
						class="shrink-0 self-start rounded-md border border-line px-2 py-0.5 text-ink-soft hover:bg-tint"
						use:tooltip={t('extension.captureFromStartTitle', { site: host })}
						onclick={() => void captureFromStart()}
					>
						{t('extension.reloadToCapture')}
					</button>
				{/if}
			</div>
		{:else if siteOn && !everyOn && site}
			<div class="flex items-center gap-2">
				<span class="min-w-0 grow truncate text-ink-soft">
					{t('extension.alwaysOnFor', { site: host })}
				</span>
				<button
					class="shrink-0 rounded-md border border-line px-2 py-0.5 text-ink-soft hover:bg-tint"
					use:tooltip={t('extension.turnOffTitle', { site: host })}
					onclick={() => site && void revoke([site])}
				>
					{t('extension.turnOff')}
				</button>
			</div>
		{/if}
		<label
			class="flex items-center gap-1.5 self-start text-xs text-muted"
			use:tooltip={t('extension.everySiteTitle')}
		>
			<input
				type="checkbox"
				checked={everyOn}
				onchange={async (e) => {
					const box = e.currentTarget;
					// Asked first, while the click still counts as the person's gesture.
					await (box.checked ? grant(EVERY_SITE) : revoke(EVERY_SITE));
					box.checked = everyOn;
				}}
			/>
			{t('extension.everySite')}
		</label>
	</div>
	<!-- Not on a tab that shows a file: the file is all it loaded, and it is listed. -->
	{#if !noAccess && siteOn && late && !missed.length && !captures.some((c) => c.id === DOCUMENT_ID)}
		<div class="flex items-center gap-2 rounded-md border border-line p-2">
			<span class="min-w-0 grow text-ink-soft">
				{t('extension.loadedBefore')}
			</span>
			{@render reload()}
		</div>
	{/if}
	{#if missed.length}
		<div class="flex flex-col gap-1 rounded-md border border-line p-2">
			<div class="flex items-center gap-2">
				<details class="min-w-0 grow">
					<summary class="cursor-pointer text-ink-soft">
						{t('extension.missed', {
							n: missed.length.toLocaleString(),
							count: missed.length
						})}
					</summary>
					<ul class="mt-1 flex flex-col gap-0.5">
						{#each missed as m (`${m.method} ${m.url}`)}
							{@const u = urlParts(m.url, page)}
							<li
								class="flex items-baseline gap-1.5"
								use:tooltip={m.url}
							>
								<span class="shrink-0 font-mono text-[10px] text-muted">
									{m.method}
								</span>
								<span class="truncate">{u.name}{u.query}</span>
								<span
									class="ml-auto shrink-0 pl-2 whitespace-nowrap text-muted tabular-nums"
								>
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
			{#snippet empty()}
				{#if !missed.length && !noAccess}
					<p class="text-muted">{t('extension.noCaptures')}</p>
				{/if}
			{/snippet}
		</CaptureBrowser>
	{/key}
</div>
