<script lang="ts">
	import { untrack } from 'svelte';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { followColorScheme } from '@arbitrary-ui/viewer/colorScheme';
	import type { Capture, CaptureList } from './capture';
	import CaptureBrowser from './CaptureBrowser.svelte';

	useLanguage(navigator.language);

	let tabId = $state<number>();
	let page = $state<string>();
	let captures = $state.raw<Capture[]>([]);
	let unreachable = $state(false);

	/** `sidepanel.html?tab=12` watches tab 12 instead of the active one, e.g. when opened as a tab. */
	const fixedTab =
		Number(new URLSearchParams(location.search).get('tab')) || undefined;

	/** Each load starts the list afresh: relay.js numbers a new page's captures from 0 again. */
	let loads = $state(0);

	async function load() {
		tabId =
			fixedTab
			?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
				?.id;
		loads++;
		captures = [];
		if (tabId === undefined) return;
		try {
			const r = await chrome.tabs.sendMessage<CaptureList>(tabId, {
				type: 'list'
			});
			unreachable = false;
			page = r.page;
			captures = r.captures;
		} catch {
			// No content script: a browser page, or a tab loaded before the extension was.
			unreachable = true;
		}
	}

	$effect(() => {
		// Its own state changes mustn't run this again.
		untrack(() => void load());
		const onMessage = (msg: unknown, sender: chrome.MessageSender) => {
			const m = msg as { type?: string; capture?: Capture };
			if (m.type === 'capture' && m.capture && sender.tab?.id === tabId) {
				unreachable = false;
				// A repeat comes back with the same id and a higher count, as the newest entry.
				captures = [
					...captures.filter((c) => c.id !== m.capture!.id),
					m.capture
				];
			}
		};
		const onActivated = () => {
			if (fixedTab === undefined) void load();
		};
		const onUpdated = (id: number, change: { status?: string }) => {
			if (id === tabId && change.status === 'loading') void load();
		};
		chrome.runtime.onMessage.addListener(onMessage);
		chrome.tabs.onActivated.addListener(onActivated);
		chrome.tabs.onUpdated.addListener(onUpdated);
		return () => {
			chrome.runtime.onMessage.removeListener(onMessage);
			chrome.tabs.onActivated.removeListener(onActivated);
			chrome.tabs.onUpdated.removeListener(onUpdated);
		};
	});

	// No theme switch in the panel: it follows the browser's light or dark mode.
	$effect(() => followColorScheme());
</script>

<div class="flex min-h-screen flex-col gap-3 p-3 text-sm">
	{#key loads}
		<CaptureBrowser
			{captures}
			{page}
		>
			{#snippet empty()}
				<p class="text-muted">
					{unreachable ? t('extension.unreachable') : t('extension.noCaptures')}
				</p>
			{/snippet}
		</CaptureBrowser>
	{/key}
</div>
