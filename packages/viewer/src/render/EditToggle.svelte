<!-- Edit: switches between reading and editing, from its button or E. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconPencil from '~icons/lucide/pencil';
	import type { EditMode, NotEditable } from './edit-mode.svelte';
	import { inBackground } from './in-background';
	import { tooltip } from './tooltip.svelte.ts';
	import { eventTarget, typingIn } from './typing';

	/**
	 * Shows the mode on every document: filled while it is on, an outline while it is off, which is told without
	 * color. On one that can't be changed its pencil is dimmed, and it says why; it still works there, as the mode is the reader's and not the file's. E does the same: not while
	 * typing, nor in a menu or a dialog.
	 */
	let {
		mode,
		blocked,
		onedit,
		class: className = ''
	}: {
		mode: EditMode;
		/** Says why the document shown can't be changed; undefined where it can. */
		blocked?: NotEditable;
		/** Runs once the reader turned editing on. */
		onedit?: () => void;
		/** Styles the button as the host's other buttons beside it. */
		class?: string;
	} = $props();

	const toggle = () =>
		inBackground(mode.toggle().then(() => void (mode.on && onedit?.())));

	function onWindowKey(e: KeyboardEvent) {
		if (e.key !== 'e' && e.key !== 'E') return;
		if (e.defaultPrevented) return;
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typingIn(e)) return;
		const on = eventTarget(e);
		if (on instanceof Element && on.closest('[role=menu], dialog')) return;
		e.preventDefault();
		toggle();
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<button
	class={[
		`${className} edit-values`,
		{ on: mode.on, blocked: blocked !== undefined }
	]}
	onclick={toggle}
	aria-label={t('document.edit')}
	aria-pressed={mode.on}
	{@attach tooltip(() =>
		blocked === undefined
			? t('document.editTitle')
			: t(mode.on ? 'document.editBlockedOn' : 'document.editBlockedOff', {
					why: blocked
				})
	)}
>
	<IconPencil aria-hidden="true" />
</button>

<style>
	@layer reset, base, components;
	@layer components {
		/* Filled, whatever the host's buttons look like and under the pointer too: beside them in any theme it
		   is the only one that is. */
		.edit-values.on {
			border-color: var(--color-accent-solid) !important;
			background-color: var(--color-accent-solid) !important;
			color: var(--color-on-accent) !important;
		}
		/* The file can't be changed: the pencil alone dims, so the button still shows the mode. */
		.blocked :global(svg) {
			opacity: 0.45;
		}
		.blocked.on :global(svg) {
			opacity: 0.6;
		}
	}
</style>
