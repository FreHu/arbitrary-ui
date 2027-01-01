<script lang="ts">
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import LinkedFileLine from '../render/diagram/LinkedFileLine.svelte';
	import LinkedList from '../render/diagram/LinkedList.svelte';
	import QuestionDialog from '../render/QuestionDialog.svelte';
	import { composing } from '../render/typing';
	import type { FileAsker, LinkedChoice } from './linked-choice.svelte.ts';

	/** Asks which linked files an export takes along (`asker.asked`), and says what goes and what stays out. */
	let { asker }: { asker: FileAsker } = $props();

	const format = (n: number) => formatCount(n, uiLanguage());
	/** Shows this many of the files the document shows, which can't be changed, before "Show more". */
	const SHOWN = 5;

	function onkeydown(e: KeyboardEvent) {
		if (composing(e) || e.key !== 'Enter' || e.defaultPrevented) return;
		e.preventDefault();
		asker.answer(true);
	}
</script>

{#if asker.asked}
	{#key asker.asked}
		{@render dialog(asker.asked)}
	{/key}
{/if}

{#snippet dialog(choice: LinkedChoice)}
	<QuestionDialog
		title={t('exportFiles.title', { file: choice.saves })}
		body={choice.page ? t('exportFiles.body') : t('exportFiles.bodyZip')}
		no={t('common.cancel')}
		class="export-files"
		onanswer={(go) => asker.answer(go)}
	>
		{#each choice.own as said (said.text)}
			<p class={['own', { warn: said.warn }]}>{said.text}</p>
		{/each}
		<!-- Enter on a file exports, as it does on the button: nothing here is filled in. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="files"
			{onkeydown}
		>
			<LinkedList
				model={choice.model}
				web={[]}
				fences={[]}
				{format}
				matches={() => false}
				first={{ shown: SHOWN }}
				picks={choice}
			/>
			{#if choice.out.length}
				<h3 class="heading">
					{t('exportFiles.out', { n: format(choice.out.length) })}
				</h3>
				<ul>
					{#each choice.out as { file, why, shown } (file.key)}
						<li class={['out', { missing: shown }]}>
							<LinkedFileLine
								node={{ id: file.key, file, depth: 0, opens: false }}
								{format}
								grouped
								told={why}
								plain
							/>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		<p
			class={['total', { warn: choice.stopped }]}
			aria-live="polite"
			aria-busy={choice.working}
		>
			{choice.total}
		</p>
		{#snippet yes(answer)}
			<!-- svelte-ignore a11y_autofocus -->
			<button
				class="primary-button"
				autofocus
				onclick={answer}
			>
				{t('exportFiles.now')}
			</button>
		{/snippet}
	</QuestionDialog>
{/snippet}

<style>
	@layer reset, base, components;
	@layer components {
		:global(.question.export-files) {
			display: flex;
			flex-direction: column;
			width: min(38rem, calc(100vw - 2rem));
			max-height: min(40rem, calc(100dvh - 2rem));
		}
		.own {
			margin-bottom: 0.5rem;
			color: var(--color-muted);
			overflow-wrap: anywhere;
		}
		.files {
			flex: 1;
			min-height: 4rem;
			overflow-y: auto;
			margin-inline: -1rem;
			padding: 0 0.75rem 0.5rem;
			border-block: 1px solid var(--color-line);
		}
		.heading {
			padding: 0.75rem 0.5rem 0.25rem;
			font-size: var(--text-xs);
			font-weight: 600;
			color: var(--color-muted);
		}
		/* In line with the names above: past the arrow and the box. */
		.out {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.25rem 0.5rem 0.25rem 3.25rem;
			line-height: var(--text-sm--line-height);
			color: var(--color-ink-soft);
		}
		.warn,
		.missing {
			color: var(--color-warn);
		}
		.total {
			margin-block: 0.75rem;
			&[aria-busy='true'] {
				color: var(--color-muted);
			}
		}
	}
</style>
