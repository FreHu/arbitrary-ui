<!-- @component The chat's part of the toolbar: the way back from a file a link opened, what isn't saved or went wrong, and what can be done about it. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import ContextMenu from '@arbitrary-ui/viewer/render/ContextMenu.svelte';
	import { belowEnd } from '@arbitrary-ui/viewer/render/floating';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import IconBack from '~icons/lucide/arrow-left';
	import IconChevronDown from '~icons/lucide/chevron-down';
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
		onback,
		onsave,
		onundo,
		onredo
	}: {
		file: ChatFile;
		/** Holds the files the document names, for a button that loads those that wait. */
		named: NamedFiles;
		onback: () => void;
		/** Saves once the change being made is in: a rename reaches the aui file's text after the data's. */
		onsave: () => Promise<void>;
		onundo: () => void;
		onredo: () => void;
	} = $props();

	const count = $derived(file.edits.length);
	const last = $derived(file.left.at(-1));
	/** Holds where the save button's menu opens; undefined while it's closed. */
	let menuAt = $state<ReturnType<typeof belowEnd>>();
	let arrow = $state<HTMLButtonElement>();
	const discard = () => inBackground(file.discard());
	const editing = $derived(file.editing && file.changeable);
	const counted = (n: number) => ({ count: n, n: n.toLocaleString() });

	function wordsOf(trouble: Trouble) {
		switch (trouble.kind) {
			case 'clash':
				return t('chat.clash', { line: trouble.line });
			case 'locked':
				return t('chat.locked', { name: trouble.name });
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
	{#if last}
		<button
			class="form-control tool-icon-button top-button"
			disabled={count > 0}
			onclick={onback}
			aria-label={t('common.backTo', { file: last.file.name })}
			{@attach tooltip(() => t('common.backTo', { file: last.file.name }))}
		>
			<IconBack aria-hidden="true" />
		</button>
		<span
			class="name"
			{@attach tooltip(() => file.file?.path ?? '')}
		>
			{file.file?.name}
		</span>
	{/if}
	<!-- The save button shows the count: here it is for a screen reader, which hears it change. -->
	<span
		class={['status', { 'sr-only': count > 0 && !file.saving }]}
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
			<span class="split-button">
				<button
					class="form-control top-button"
					onclick={() => inBackground(onsave())}
					{@attach tooltip(() => t('chat.unsaved', counted(count)))}
				>
					{t('chat.save', { n: count.toLocaleString() })}
				</button>
				<button
					bind:this={arrow}
					class="form-control top-button"
					aria-label={t('chat.saveMenu')}
					aria-haspopup="menu"
					aria-expanded={menuAt !== undefined}
					onclick={() => (menuAt = menuAt ? undefined : belowEnd(arrow!))}
				>
					<IconChevronDown aria-hidden="true" />
				</button>
			</span>
			{#if menuAt}
				<ContextMenu
					{...menuAt}
					anchor={arrow}
					items={[{ label: t('common.discardChanges'), onclick: discard }]}
					label={t('chat.saveMenu')}
					onclose={() => (menuAt = undefined)}
				/>
			{/if}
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
		{#if file.trouble.kind === 'clash'}
			<button
				class="form-control top-button"
				onclick={discard}
			>
				{t('common.discardChanges')}
			</button>
		{/if}
	</p>
{/if}

<style>
	.unsaved {
		display: flex;
		/* The name gives way before the line breaks in two. */
		flex: 1 1 0;
		min-width: min-content;
		align-items: center;
		gap: 0.375rem;
	}
	.name {
		flex: 1 1 0;
		min-width: 4rem;
		max-width: max-content;
		overflow: hidden;
		font-size: var(--text-sm);
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.status {
		overflow: hidden;
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--color-muted);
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
