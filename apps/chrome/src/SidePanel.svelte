<script lang="ts">
	import { untrack } from 'svelte';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatBytes } from '@arbitrary-ui/core/infer/values';
	import { followColorScheme } from '@arbitrary-ui/viewer/colorScheme';
	import {
		urlParts,
		WATCH_PORT,
		watchKey,
		type Capture,
		type Missed,
		type RelayMessage
	} from './capture';
	import CaptureBrowser from './CaptureBrowser.svelte';

	useLanguage(navigator.language);

	let tabId = $state<number>();
	let page = $state<string>();
	let captures = $state.raw<Capture[]>([]);
	/** JSON the page loaded before this panel watched it: listed, its bodies never read. */
	let missed = $state.raw<Missed[]>([]);
	let unreachable = $state(false);

	/** `sidepanel.html?tab=12` watches tab 12 instead of the active one, e.g. when opened as a tab. */
	const fixedTab =
		Number(new URLSearchParams(location.search).get('tab')) || undefined;

	/** Each connection starts the list afresh: relay.js numbers a new page's captures from 0 again. */
	let loads = $state(0);
	let port: chrome.runtime.Port | undefined;

	/**
	 * Watches the tab: relay.js has the page read bodies from now on, sends what it holds, then
	 * each new one. The flag in session storage has a reload read them from its first response.
	 */
	function watch() {
		port?.disconnect();
		port = undefined;
		loads++;
		captures = [];
		missed = [];
		if (tabId === undefined) return;
		void chrome.storage.session.set({ [watchKey(tabId)]: true });
		let greeted = false;
		const p = chrome.tabs.connect(tabId, { name: WATCH_PORT });
		port = p;
		p.onMessage.addListener((msg) => {
			const m = msg as RelayMessage;
			if (m.type === 'hello') {
				greeted = true;
				unreachable = false;
				page = m.page;
				missed = m.missed;
			} else if (m.type === 'capture')
				// A repeat comes back with the same id and a higher count, as the newest entry.
				captures = [
					...captures.filter((c) => c.id !== m.capture.id),
					m.capture
				];
			else
				missed = [
					...missed.filter(
						(x) => x.method !== m.missed.method || x.url !== m.missed.url
					),
					m.missed
				];
		});
		p.onDisconnect.addListener(() => {
			void chrome.runtime.lastError;
			if (port !== p) return;
			port = undefined;
			// Never answered: no content script (a browser page, or a tab loaded before the
			// extension was). Answered, then gone: the page is navigating; onUpdated reconnects.
			if (!greeted) unreachable = true;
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
			if (change.status === 'loading') watch();
			else if (change.status === 'complete' && !port) watch();
		};
		chrome.tabs.onActivated.addListener(onActivated);
		chrome.tabs.onUpdated.addListener(onUpdated);
		addEventListener('pagehide', unwatch);
		return () => {
			chrome.tabs.onActivated.removeListener(onActivated);
			chrome.tabs.onUpdated.removeListener(onUpdated);
			removeEventListener('pagehide', unwatch);
			port?.disconnect();
			unwatch();
		};
	});

	// No theme switch in the panel: it follows the browser's light or dark mode.
	$effect(() => followColorScheme());
</script>

<div class="flex min-h-screen flex-col gap-3 p-3 text-sm">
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
								title={m.url}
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
				<button
					class="shrink-0 self-start rounded-md border border-line px-2 py-0.5 text-ink-soft hover:bg-tint"
					title={t('extension.reloadToCaptureTitle')}
					onclick={() => tabId !== undefined && void chrome.tabs.reload(tabId)}
				>
					{t('extension.reloadToCapture')}
				</button>
			</div>
		</div>
	{/if}
	{#key loads}
		<CaptureBrowser
			{captures}
			{page}
		>
			{#snippet empty()}
				{#if !missed.length}
					<p class="text-muted">
						{unreachable
							? t('extension.unreachable')
							: t('extension.noCaptures')}
					</p>
				{/if}
			{/snippet}
		</CaptureBrowser>
	{/key}
</div>
