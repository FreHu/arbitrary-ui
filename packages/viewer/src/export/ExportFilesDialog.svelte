<script lang="ts">
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import LinkedFileLine from '../render/diagram/LinkedFileLine.svelte';
	import LinkedList from '../render/diagram/LinkedList.svelte';
	import SaidLine from '../render/diagram/SaidLine.svelte';
	import QuestionDialog from '../render/QuestionDialog.svelte';
	import { composing } from '../render/typing';
	import type { FileAsker, LinkedChoice } from './linked-choice.svelte.ts';

	/**
	 * Shows what an export takes before it is saved (`asker.asked`): the document, what the page doesn’t show or masks of
	 * it, the files that go along, with a box for each linked one, and what stays out.
	 */
	let { asker }: { asker: FileAsker } = $props();

	const format = (n: number) => formatCount(n, uiLanguage());
	/** Shows this many of the files the document shows, which can't be changed, before "Show more". */
	const SHOWN = 5;
	/** Holds how far in the document's name starts: past its icon. */
	const NAMED_AT = '2rem';

	function onkeydown(e: KeyboardEvent) {
		if (composing(e) || e.key !== 'Enter' || e.defaultPrevented) return;
		// Read all is pressed, not the dialog's own button.
		if ((e.target as Element).closest('button:not([tabindex])')) return;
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
		body={choice.picks
			? t(choice.page ? 'exportFiles.body' : 'exportFiles.bodyZip')
			: undefined}
		no={t('common.cancel')}
		class="export-files"
		onanswer={(go) => asker.answer(go)}
	>
		<!-- Enter on a file exports, as it does on the button: nothing here is filled in. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="files"
			{onkeydown}
		>
			<div class="document">
				<LinkedFileLine
					node={{
						id: '',
						file: choice.document.file,
						depth: 0,
						opens: false
					}}
					{format}
					grouped
					told={choice.document.size ?? ''}
					plain
				/>
			</div>
			{#if choice.part}
				<SaidLine
					warn
					inset={NAMED_AT}
				>
					{choice.part.text}
					{#if choice.part.readWhole}
						<button
							class="link"
							onclick={() => {
								// The dialog goes with its answer, and what it shows with it.
								const readWhole = choice.part?.readWhole;
								asker.answer(false);
								readWhole?.();
							}}
						>
							{t('app.readAll')}
						</button>
					{/if}
				</SaidLine>
			{/if}
			{#each choice.own as said (said.text)}
				<SaidLine
					warn={said.warn}
					inset={NAMED_AT}
				>
					{said.text}
				</SaidLine>
			{/each}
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
		.document {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.5rem 0.5rem 0.25rem;
			font-weight: 600;
		}
		.files {
			flex: 1;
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
		.total.warn,
		.missing {
			color: var(--color-warn);
		}
		.total {
			min-height: var(--text-sm--line-height);
			margin-block: 0.75rem;
			&[aria-busy='true'] {
				color: var(--color-muted);
			}
		}
	}
</style>
