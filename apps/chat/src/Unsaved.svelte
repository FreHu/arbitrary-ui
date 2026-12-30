<!-- @component The chat's part of the toolbar: what isn't saved or went wrong, and what can be done about it. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import IconRedo from '~icons/lucide/redo-2';
	import IconUndo from '~icons/lucide/undo-2';
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import type { NamedFiles } from './named-files.svelte.ts';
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
		named,
		onundo,
		onredo
	}: {
		file: ChatFile;
		/** Holds the files the document names, for a button that loads those that wait. */
		named: NamedFiles;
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
	async function load() {
		file.trouble = undefined;
		try {
			await named.load();
		} catch (error) {
			file.trouble = { kind: 'notRead', error };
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

<div class="unsaved">
	<span
		class={['status', { waits: count > 0 }]}
		role="status"
	>
		{status}
	</span>
	{#if named.waiting}
		<button
			class="form-control top-button"
			disabled={named.loading}
			onclick={() => inBackground(load())}
			{@attach tooltip(() => t('chat.loadTitle'))}
		>
			{t('chat.load', counted(named.waiting))}
		</button>
	{/if}
	{#if !file.saving}
		{#if count}
			<button
				class="form-control top-button"
				onclick={() => inBackground(file.save())}
			>
				{t('chat.save')}
			</button>
			<button
				class="form-control top-button"
				onclick={() => inBackground(file.discard())}
			>
				{t('chat.discard')}
			</button>
		{/if}
		{#if editing}
			<button
				class="form-control tool-icon-button top-button"
				onclick={onundo}
				aria-label={t('chat.undo')}
				{@attach tooltip(() => t('chat.undo'))}
			>
				<IconUndo aria-hidden="true" />
			</button>
			<button
				class="form-control tool-icon-button top-button"
				onclick={onredo}
				aria-label={t('chat.redo')}
				{@attach tooltip(() => t('chat.redo'))}
			>
				<IconRedo aria-hidden="true" />
			</button>
		{/if}
	{/if}
</div>
{#if file.trouble}
	<p
		class="trouble"
		role="alert"
	>
		{wordsOf(file.trouble)}
	</p>
{/if}

<style>
	.unsaved {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.375rem;
		margin-right: auto;
	}
	.status {
		overflow: hidden;
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--color-muted);
		&.waits {
			color: var(--color-ink);
			font-weight: 600;
		}
	}
	/* A line of its own, under the buttons. */
	.trouble {
		order: 1;
		flex: 0 0 100%;
		margin: 0;
		font-size: var(--text-sm);
		color: var(--color-ink-soft);
	}
</style>
