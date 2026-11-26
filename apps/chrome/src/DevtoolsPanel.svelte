<script lang="ts">
	import { onMount } from 'svelte';
	import { t, useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { base64ToBytes } from '@arbitrary-ui/core/infer/base64';
	import { decodeBytes } from '@arbitrary-ui/core/input/decode';
	import { DisplaySettings } from '@arbitrary-ui/viewer/settings.svelte.ts';
	import { isCaptured, MAX_BYTES, withCapture, type Capture } from './capture';
	import CaptureBrowser from './CaptureBrowser.svelte';

	/**
	 * Adds a tab to DevTools that lists the inspected page's JSON responses from DevTools' own network log. It
	 * needs nothing in the page, and sees what the page's own code never touches (workers, frames,
	 * requests sent before its scripts ran), but only since DevTools opened.
	 */
	const settings = new DisplaySettings();
	// DevTools has a theme of its own: "same as the system" means DevTools' here.
	settings.apply({
		surroundingsDark: chrome.devtools.panels.themeName === 'dark'
	});
	// Before rendering, so the panel doesn't draw once in the old language.
	$effect.pre(() => useLanguage(settings.language));

	let page = $state<string>();
	let captures = $state.raw<Capture[]>([]);
	/** A navigation starts the list afresh, as DevTools' Network tab does. */
	let loads = $state(0);
	let next = 0;
	/** Holds the log's entries already taken: a request can come both from the log and as it finishes. */
	// Not state: nothing renders from it.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const seen = new Set<string>();

	function record(r: chrome.devtools.Request) {
		if (!isCaptured(r.response.content.mimeType)) return;
		const key = `${r.startedDateTime} ${r.request.method} ${r.request.url}`;
		if (seen.has(key)) return;
		seen.add(key);
		r.getContent((content, encoding) => {
			if (!content || content.length > MAX_BYTES) return;
			const text =
				encoding === 'base64'
					? decodeBytes(base64ToBytes(content), navigator.language).text
					: content;
			captures = withCapture(
				captures,
				{
					method: r.request.method,
					url: r.request.url,
					status: r.response.status,
					text,
					at: Date.parse(r.startedDateTime) || Date.now(),
					type: r.response.content.mimeType
				},
				() => next++
			);
		});
	}

	onMount(() => {
		const network = chrome.devtools.network;
		const onNavigated = (url: string) => {
			page = url;
			captures = [];
			seen.clear();
			loads++;
		};
		chrome.devtools.inspectedWindow.eval<string>(
			'location.href',
			(href) => (page ??= href)
		);
		network.getHAR((har) => har.entries.forEach(record));
		network.onRequestFinished.addListener(record);
		network.onNavigated.addListener(onNavigated);
		return () => {
			network.onRequestFinished.removeListener(record);
			network.onNavigated.removeListener(onNavigated);
		};
	});
</script>

<div class="panel-page">
	{#key loads}
		<CaptureBrowser
			{captures}
			{page}
			{settings}
		>
			{#snippet empty()}
				<p class="empty">{t('extension.devtoolsEmpty')}</p>
			{/snippet}
		</CaptureBrowser>
	{/key}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.empty {
			color: var(--color-muted);
		}
	}
</style>
