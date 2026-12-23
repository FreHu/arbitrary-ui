<!-- Asks for a name: a new file's, a new folder's, a folder's new one. What is wrong with it is said under the field. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { nameAsked, type NameQuestion } from './ask.svelte';
	import QuestionDialog from '@arbitrary-ui/viewer/render/QuestionDialog.svelte';

	const uid = $props.id();
	let problem = $state<string>();
	/** The name is being used: a second Enter mustn't make a second file. */
	let busy = $state(false);

	/** Starts the field on the question's name, its part before the extension picked. */
	const starts = (q: NameQuestion) => (field: HTMLInputElement) => {
		problem = undefined;
		busy = false;
		field.value = q.typed;
		field.focus();
		field.setSelectionRange(0, q.picked);
	};

	async function use(
		q: NonNullable<typeof nameAsked.current>,
		field: HTMLInputElement
	) {
		if (busy) return;
		busy = true;
		problem = await q.use(field.value.trim());
		busy = false;
		if (problem === undefined) q.close();
		else field.focus();
	}
</script>

{#if nameAsked.current}
	{const question = $derived(nameAsked.current)}
	<QuestionDialog
		title={question.title}
		no={t('common.cancel')}
		onanswer={() => question.close()}
	>
		{#snippet yes()}
			<button
				class="primary-button"
				type="submit"
				form="{uid}-form"
			>
				{question.yes}
			</button>
		{/snippet}
		<form
			id="{uid}-form"
			onsubmit={(e) => {
				e.preventDefault();
				inBackground(
					use(question, e.currentTarget.elements[0] as HTMLInputElement)
				);
			}}
		>
			<input
				{@attach starts(question)}
				class="form-control name"
				type="text"
				aria-label={question.title}
				aria-invalid={problem !== undefined}
				aria-describedby="{uid}-problem"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				enterkeyhint="done"
				oninput={() => (problem = undefined)}
			/>
			<!-- Keeps its line while empty, so the buttons don't move, and is there before it speaks. -->
			<p
				id="{uid}-problem"
				class="problem"
				role="alert"
			>
				{problem}
			</p>
		</form>
	</QuestionDialog>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.name {
			width: 100%;
			/* Safari on a phone zooms the page into a field with smaller text. */
			@media (pointer: coarse) {
				font-size: 1rem;
			}
			&[aria-invalid='true'] {
				border-color: var(--color-bad-solid);
			}
		}
		.problem {
			min-height: 1.5em;
			margin: 0.25rem 0;
			color: var(--color-bad-ink);
			font-size: var(--text-sm);
		}
	}
</style>
