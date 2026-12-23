<!-- Edit values: turns changing a table's values in place on and off, from its button or E. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconPencil from '~icons/lucide/pencil';
	import { tooltip } from './tooltip.svelte.ts';
	import { eventTarget, typingIn } from './typing';

	/**
	 * Shows the button where a host can write the document's text. E turns it on and off while the
	 * button shows: not while typing, nor in a menu or a dialog.
	 */
	let {
		editing = $bindable(false),
		class: className = ''
	}: {
		/** Says the reader turned editing on. */
		editing?: boolean;
		/** Styles the button as the host's other buttons beside it. */
		class?: string;
	} = $props();

	function onWindowKey(e: KeyboardEvent) {
		if (e.key !== 'e' && e.key !== 'E') return;
		if (e.defaultPrevented) return;
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typingIn(e)) return;
		const on = eventTarget(e);
		if (on instanceof Element && on.closest('[role=menu], dialog')) return;
		e.preventDefault();
		editing = !editing;
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<button
	class={[`${className} edit-values`, { active: editing }]}
	onclick={() => (editing = !editing)}
	aria-label={t('document.edit')}
	aria-pressed={editing}
	{@attach tooltip(() => t('document.editTitle'))}
>
	<IconPencil aria-hidden="true" />
</button>
