<!-- Delete confirmation dialog. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { deleteAsk } from './ask-delete.svelte';
	import QuestionDialog from './QuestionDialog.svelte';
</script>

{#if deleteAsk.current}
	{const ask = $derived(deleteAsk.current)}
	<QuestionDialog
		title={t('folders.deleteTitle')}
		body={ask.message}
		no={t('common.cancel')}
		onanswer={ask.answer}
	>
		{#snippet yes(answer)}
			<button
				class="danger"
				onclick={answer}
			>
				{t('folders.deleteNow')}
			</button>
		{/snippet}
	</QuestionDialog>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.danger {
			padding: 0.375rem 0.75rem;
			border-radius: var(--radius-md);
			background-color: var(--color-bad-solid);
			color: var(--color-on-accent);
			font-weight: var(--weight-medium);
			@media (hover: hover) {
				&:hover {
					opacity: 0.9;
				}
			}
		}
	}
</style>
