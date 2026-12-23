<script lang="ts">
	// Shows the keys a phone's keyboard lacks, for a list open in a markdown field: nest, take out, move up and
	// down, and Done, which closes the field. Only on a touch screen, above the on-screen keyboard.
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconDown from '~icons/lucide/arrow-down';
	import IconUp from '~icons/lucide/arrow-up';
	import IconNest from '~icons/lucide/list-indent-increase';
	import IconUnnest from '~icons/lucide/list-indent-decrease';

	/** Names what a button does in the list (live-markdown.ts' listPresses). */
	export type ListPress = 'nest' | 'unnest' | 'up' | 'down';

	let {
		onpress,
		ondone
	}: { onpress: (what: ListPress) => void; ondone: () => void } = $props();

	const buttons = $derived([
		{
			what: 'unnest' as const,
			icon: IconUnnest,
			label: t('value.markdownListUnnest')
		},
		{
			what: 'nest' as const,
			icon: IconNest,
			label: t('value.markdownListNest')
		},
		{ what: 'up' as const, icon: IconUp, label: t('value.markdownListUp') },
		{
			what: 'down' as const,
			icon: IconDown,
			label: t('value.markdownListDown')
		}
	]);

	/** Counts how much of the window's foot the on-screen keyboard covers: a browser may lay it over the page. */
	let covered = $state(0);
	$effect(() => {
		const seen = window.visualViewport;
		if (!seen) return;
		const measure = () =>
			(covered = Math.max(
				0,
				Math.round(window.innerHeight - seen.height - seen.offsetTop)
			));
		measure();
		seen.addEventListener('resize', measure);
		seen.addEventListener('scroll', measure);
		return () => {
			seen.removeEventListener('resize', measure);
			seen.removeEventListener('scroll', measure);
		};
	});

	/** Leaves the keyboard in the text: a press would take it, and the field would close. */
	const stay = (e: Event) => e.preventDefault();
</script>

<div
	class="au-touch-keys"
	role="toolbar"
	aria-label={t('value.markdownListKeys')}
	style:bottom="{covered}px"
>
	{#each buttons as b (b.what)}
		<button
			type="button"
			tabindex="-1"
			aria-label={b.label}
			onmousedown={stay}
			onclick={() => onpress(b.what)}
		>
			<b.icon aria-hidden="true" />
		</button>
	{/each}
	<button
		type="button"
		tabindex="-1"
		class="done"
		onmousedown={stay}
		onclick={ondone}
	>
		{t('value.markdownListDone')}
	</button>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.au-touch-keys {
			display: none;
			@media (pointer: coarse) {
				display: flex;
			}
			/* In sight however long the list is. */
			position: sticky;
			z-index: 1;
			gap: 0.25rem;
			margin-block-start: 0.25rem;
			padding: 0.25rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			background: var(--color-surface);
		}
		button {
			display: flex;
			align-items: center;
			justify-content: center;
			min-width: 2.75rem;
			height: 2.75rem;
			border: none;
			border-radius: var(--radius-md);
			background: none;
			color: var(--color-ink);
			touch-action: manipulation;
			&:active {
				background: var(--color-tint);
			}
			:global(svg) {
				width: 1.25rem;
				height: 1.25rem;
			}
		}
		.done {
			margin-inline-start: auto;
			padding-inline: 0.75rem;
			color: var(--color-accent);
			font-weight: 600;
		}
	}
</style>
