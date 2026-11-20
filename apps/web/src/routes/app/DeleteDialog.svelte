<!-- Shows the question askToDelete asks: what goes, Cancel first and focused, Delete in the colour of what can't be undone. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { deleteAsk } from './ask-delete.svelte';

	const title = $props.id();

	/** Puts the dialog in the top layer, above everything; Esc answers Cancel. */
	function modal(node: HTMLDialogElement) {
		node.showModal();
	}
</script>

{#if deleteAsk.current}
	{@const ask = deleteAsk.current}
	<dialog
		use:modal
		class="modal question"
		aria-labelledby={title}
		onclose={() => ask.answer(false)}
	>
		<h2
			id={title}
			class="question-title"
		>
			{t('folders.deleteTitle')}
		</h2>
		<p class="question-body">{ask.message}</p>
		<div class="answers">
			<!-- svelte-ignore a11y_autofocus -->
			<button
				class="secondary-button"
				autofocus
				onclick={() => ask.answer(false)}
			>
				{t('folders.keep')}
			</button>
			<button
				class="danger"
				onclick={() => ask.answer(true)}
			>
				{t('folders.deleteNow')}
			</button>
		</div>
	</dialog>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.answers {
			display: flex;
			justify-content: flex-end;
			gap: 0.5rem;
		}
		.danger {
			padding: 0.375rem 0.75rem;
			border-radius: var(--radius-md);
			background-color: var(--color-bad-solid);
			color: var(--color-on-accent);
			font-weight: 500;
			@media (hover: hover) {
				&:hover {
					opacity: 0.9;
				}
			}
		}
	}
</style>
