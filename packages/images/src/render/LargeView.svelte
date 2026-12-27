<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import type { Snippet } from 'svelte';
	import IconChevronLeft from '~icons/lucide/chevron-left';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconX from '~icons/lucide/x';
	import { t } from '../i18n/index';

	/**
	 * Shows one of several images large, over the page, while `open` holds its index: a bar with
	 * the title, previous, next and close, the image under it. The arrow keys step, and closing
	 * gives focus back to the thumbnail `thumbOf` names.
	 */
	let {
		open = $bindable(),
		class: className,
		label,
		previous,
		next,
		onstep,
		thumbOf,
		title,
		children
	}: {
		open: number | undefined;
		class: string;
		label: string | undefined;
		previous: string;
		next: string;
		onstep: (by: number) => void;
		thumbOf: (i: number) => HTMLElement | undefined;
		title: Snippet<[number]>;
		children: Snippet<[number]>;
	} = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (open !== undefined && dialog && !dialog.open) dialog.showModal();
	});

	function closed() {
		const i = open;
		open = undefined;
		if (i !== undefined) thumbOf(i)?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.key === 'ArrowLeft') onstep(-1);
		else if (e.key === 'ArrowRight') onstep(1);
		else return;
		e.preventDefault();
	}
</script>

<dialog
	bind:this={dialog}
	class={[className, 'modal large']}
	aria-label={label}
	onclose={closed}
	{onkeydown}
>
	{#if open !== undefined}
		<div class="bar">
			{@render title(open)}
			<button
				class="tool-button tool-icon-button compact"
				aria-label={previous}
				{@attach tooltip(() =>
					t('images.gallery.stepTitle', { action: previous, key: '←' })
				)}
				onclick={() => onstep(-1)}
			>
				<IconChevronLeft aria-hidden="true" />
			</button>
			<button
				class="tool-button tool-icon-button compact"
				aria-label={next}
				{@attach tooltip(() =>
					t('images.gallery.stepTitle', { action: next, key: '→' })
				)}
				onclick={() => onstep(1)}
			>
				<IconChevronRight aria-hidden="true" />
			</button>
			<button
				class="tool-button tool-icon-button compact"
				aria-label={t('images.gallery.close')}
				{@attach tooltip(() => t('images.gallery.closeTitle'))}
				onclick={() => dialog?.close()}
			>
				<IconX aria-hidden="true" />
			</button>
		</div>
		{@render children(open)}
	{/if}
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.large {
			width: calc(100vw - 2rem);
			max-width: none;
			height: calc(100vh - 2rem);
			max-height: none;
			padding: 0.75rem 1rem 1rem;
			&[open] {
				display: flex;
				flex-direction: column;
				gap: 0.75rem;
			}
		}
		.bar {
			display: flex;
			align-items: center;
			gap: 0.375rem;
		}
	}
</style>
