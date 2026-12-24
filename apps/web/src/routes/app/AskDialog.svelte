<!-- Shows the question `ask` holds: a delete, a schema replaced, a file saved as UTF-8 or before it closes, starting over. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { asked } from './ask.svelte';
	import QuestionDialog from '@arbitrary-ui/viewer/render/QuestionDialog.svelte';
</script>

{#if asked.current}
	{const question = $derived(asked.current)}
	<QuestionDialog
		title={question.title}
		body={question.body}
		no={question.no ?? t('common.cancel')}
		onanswer={question.answer}
	>
		{#snippet yes(answer)}
			{#if question.other}
				<button
					class="secondary-button"
					onclick={() => question.answer('other')}
				>
					{question.other}
				</button>
			{/if}
			<button
				class={question.danger ? 'danger' : 'primary-button'}
				onclick={answer}
			>
				{question.yes}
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
