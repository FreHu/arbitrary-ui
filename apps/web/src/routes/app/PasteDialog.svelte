<!-- A field to paste into, where the browser doesn't let the page read the clipboard: pasting answers it. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import QuestionDialog from '@arbitrary-ui/viewer/render/QuestionDialog.svelte';
	import { pasteAsked } from './ask.svelte';

	const focused = (field: HTMLTextAreaElement) => field.focus();
</script>

{#if pasteAsked.current}
	{const question = $derived(pasteAsked.current)}
	<QuestionDialog
		title={t('app.pasteHere')}
		body={t('app.pasteRefused')}
		no={t('common.cancel')}
		onanswer={() => question.answer()}
	>
		<!-- No on-screen keyboard: it would cover the dialog, and nothing is typed here. -->
		<textarea
			{@attach focused}
			class="form-control field"
			rows="3"
			aria-label={t('app.pasteHere')}
			autocomplete="off"
			spellcheck="false"
			inputmode="none"
			onpaste={(e) => {
				e.preventDefault();
				question.answer(e.clipboardData?.getData('text/plain') ?? '');
			}}></textarea>
	</QuestionDialog>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.field {
			display: block;
			margin-block: 0.5rem 0.75rem;
			resize: none;
		}
	}
</style>
