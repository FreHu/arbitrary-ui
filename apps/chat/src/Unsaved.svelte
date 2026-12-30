<!-- @component The line under the document: what isn't saved or went wrong, and what can be done about it. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import type { ChatFile, Trouble } from './chat-file.svelte.ts';

	/** Words what went wrong where nothing more is to be told. */
	const PLAIN = {
		late: 'chat.late',
		closed: 'chat.closed',
		changed: 'chat.changed',
		unreadable: 'chat.unreadable'
	} as const;

	const {
		file,
		onundo,
		onredo
	}: {
		file: ChatFile;
		onundo: () => void;
		onredo: () => void;
	} = $props();

	const count = $derived(file.edits.length);
	const editing = $derived(file.editing && file.changeable);
	const counted = (n: number) => ({ count: n, n: n.toLocaleString() });

	function wordsOf(trouble: Trouble) {
		switch (trouble.kind) {
			case 'clash':
				return t('chat.clash', { line: trouble.line });
			case 'notRead':
				return t('chat.notRead', { reason: reasonOf(trouble.error) });
			case 'notSaved':
				return t('chat.notSaved', { reason: reasonOf(trouble.error) });
			default:
				return t(PLAIN[trouble.kind]);
		}
	}
	const status = $derived.by(() => {
		if (file.saving) return t('chat.saving', counted(count));
		if (count) return t('chat.unsaved', counted(count));
		if (file.done?.kind === 'saved')
			return t('chat.saved', counted(file.done.count));
		return file.done && t('chat.discarded');
	});
</script>

{#if file.trouble}
	<p
		class="trouble"
		role="alert"
	>
		{wordsOf(file.trouble)}
	</p>
{/if}
{#if status || editing}
	<div class="bar">
		<span
			class={{ unsaved: count > 0 }}
			role="status"
		>
			{status}
		</span>
		{#if !file.saving}
			{#if count}
				<button
					class="form-control"
					onclick={() => inBackground(file.save())}
				>
					{t('chat.save')}
				</button>
				<button
					class="form-control"
					onclick={() => inBackground(file.discard())}
				>
					{t('chat.discard')}
				</button>
			{/if}
			{#if editing}
				<button
					class="form-control"
					onclick={onundo}
				>
					{t('chat.undo')}
				</button>
				<button
					class="form-control"
					onclick={onredo}
				>
					{t('chat.redo')}
				</button>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.trouble {
		margin: 0;
		padding: 0.5rem 1rem;
		color: var(--color-muted);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0 1rem 0.75rem;
		font-size: var(--text-xs);
		color: var(--color-muted);
	}
	.unsaved {
		color: var(--color-ink);
		font-weight: 600;
	}
	button {
		padding: 0.125rem 0.5rem;
	}
</style>
