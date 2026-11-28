<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { below, onEscape } from './floating';
	import { inBackground } from './in-background';
	import type { Created } from './links';
	import { messageOf } from '@arbitrary-ui/core/infer/guards';

	/**
	 * Says what became of a link the host couldn't open, under the link; with `create`, a button
	 * that makes the missing file, with `pick` one per file the link may have meant. Goes by itself
	 * unless it offers either, and on Esc or a click elsewhere.
	 */
	let {
		anchor,
		message,
		create,
		pick,
		onclose
	}: {
		/** Holds the link clicked. */
		anchor: HTMLElement;
		message: string;
		/** Makes the file and opens it, resolving to how that went. */
		create?: () => Promise<Created>;
		/** Lists the files the link may mean, by their path from the opened folder, each opening it. */
		pick?: { path: string; open: () => void }[];
		onclose: () => void;
	} = $props();

	let busy = $state(false);
	/** Says why making the file failed, in place of the message. */
	let failed = $state<string>();
	const offers = $derived((!!create && !failed) || !!pick?.length);

	$effect(() => {
		if (offers) return;
		const id = setTimeout(onclose, 6000);
		return () => clearTimeout(id);
	});

	async function make() {
		busy = true;
		const how: Created | undefined = await create?.().catch((e: unknown) => ({
			error: messageOf(e)
		}));
		busy = false;
		if (!how || 'made' in how) onclose();
		else if ('refused' in how) failed = t('link.createRefused');
		else failed = t('link.createFailed', { reason: how.error });
	}

	/**
	 * Sits in the top layer under the link, kept on the screen. Not `floating`: that closes on any
	 * scroll or blur, and this says something the reader may need a moment to read.
	 */
	function place(node: HTMLElement, link: HTMLElement) {
		node.popover = 'manual';
		node.showPopover();
		const { x, y } = below(link);
		const r = node.getBoundingClientRect();
		node.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
		node.style.top = `${y + r.height > innerHeight - 8 ? Math.max(8, link.getBoundingClientRect().top - r.height - 4) : y}px`;
		const outside = (e: Event) => {
			if (!e.composedPath().includes(node)) onclose();
		};
		const escape = onEscape(() => onclose());
		addEventListener('pointerdown', outside, true);
		addEventListener('keydown', escape);
		return {
			destroy() {
				removeEventListener('pointerdown', outside, true);
				removeEventListener('keydown', escape);
			}
		};
	}
</script>

<div
	class="au-link-note"
	role="status"
	use:place={anchor}
>
	<span>{failed ?? message}</span>
	{#each pick ?? [] as p (p.path)}
		<button
			type="button"
			class="secondary-button"
			onclick={() => {
				onclose();
				p.open();
			}}
		>
			{p.path}
		</button>
	{/each}
	{#if create && !failed}
		<button
			type="button"
			class="secondary-button"
			disabled={busy}
			onclick={() => inBackground(make())}
		>
			{t('link.create')}
		</button>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-link-note {
			position: fixed;
			inset: auto;
			margin: 0;
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.5rem 0.75rem;
			max-width: min(27rem, calc(100vw - 2rem));
			padding: 0.5rem 0.75rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			background-color: var(--color-surface);
			color: var(--color-ink);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			box-shadow: var(--shadow-lg);
		}
	}
</style>
