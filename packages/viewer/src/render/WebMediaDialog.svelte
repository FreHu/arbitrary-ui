<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { MediaKind, WebMediaAnswer } from './web-media';

	/**
	 * Asks before an image, sound or video loads from the web: what loading it tells its site,
	 * then this one, always (where the host keeps the choice), or nothing.
	 */
	let {
		host,
		kind,
		canAlways,
		onanswer
	}: {
		host: string;
		kind: MediaKind;
		/** The host keeps the choice, so "Always" is offered. */
		canAlways: boolean;
		onanswer: (a: WebMediaAnswer) => void;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let answered = false;
	const answer = (a: WebMediaAnswer) => {
		if (answered) return;
		answered = true;
		dialog?.close();
		onanswer(a);
	};
	onMount(() => dialog?.showModal());
</script>

<!-- A modal in the top layer: above sticky headers, popups and a maximized table. Esc cancels. -->
<dialog
	bind:this={dialog}
	class="au-web-media m-auto w-[min(26rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-4 text-sm text-ink shadow-xl backdrop:bg-black/40"
	aria-labelledby="au-web-media-title"
	onclose={() => answer('no')}
>
	<h2
		id="au-web-media-title"
		class="mb-2 text-base font-semibold"
	>
		{t('webMedia.title', { host })}
	</h2>
	<p class="mb-4 text-ink-soft">{t('webMedia.body', { host, kind })}</p>
	<div class="flex flex-col gap-2">
		<button
			class="rounded-md bg-accent-solid px-3 py-1.5 font-medium text-white hover:opacity-90 dark:text-neutral-950"
			onclick={() => answer('once')}
		>
			{t('webMedia.once', { kind })}
		</button>
		{#if canAlways}
			<button
				class="rounded-md border border-line px-3 py-1.5 font-medium hover:bg-tint"
				onclick={() => answer('always')}
			>
				{t('webMedia.always')}
			</button>
			<p class="text-xs text-muted">{t('webMedia.alwaysNote')}</p>
		{/if}
		<button
			class="self-end rounded-md px-3 py-1.5 text-ink-soft hover:bg-tint"
			onclick={() => answer('no')}
		>
			{t('webMedia.cancel')}
		</button>
	</div>
</dialog>
