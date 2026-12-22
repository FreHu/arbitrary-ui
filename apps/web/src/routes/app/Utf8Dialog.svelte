<!-- The question before a file that can't hold a character typed into it is saved as UTF-8. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { utf8Ask } from './ask-utf8.svelte';
	import QuestionDialog from './QuestionDialog.svelte';

	/** Writes a character's code point as Unicode does: U+0159. */
	const codePoint = (char: string) =>
		`U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
</script>

{#if utf8Ask.current}
	{const ask = $derived(utf8Ask.current)}
	<QuestionDialog
		title={t('encoding.unfitTitle', { file: ask.file })}
		body={t('encoding.unfit', {
			encoding: ask.encoding,
			char: ask.char,
			code: codePoint(ask.char)
		})}
		no={t('encoding.unfitBack')}
		onanswer={ask.answer}
	>
		{#snippet yes(answer)}
			<button
				class="primary-button"
				onclick={answer}
			>
				{t('encoding.unfitSave')}
			</button>
		{/snippet}
	</QuestionDialog>
{/if}
