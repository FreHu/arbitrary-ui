<!-- Edit values: turns changing a table's values in place on and off, from its button or E. -->
<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import IconPencil from '~icons/lucide/pencil';
	import { inBackground } from './in-background';
	import { tooltip } from './tooltip.svelte.ts';
	import { eventTarget, typingIn } from './typing';

	/**
	 * Shows the button where a host can write the document's text. E turns it on and off while the
	 * button shows: not while typing, nor in a menu or a dialog.
	 */
	let {
		editing = $bindable(false),
		finish,
		class: className = ''
	}: {
		/** Says the reader turned editing on. */
		editing?: boolean;
		/** Writes what is typed in an open field, before editing goes off; resolves to whether it was taken. */
		finish?: () => Promise<boolean>;
		/** Styles the button as the host's other buttons beside it. */
		class?: string;
	} = $props();

	/** Turns editing on, or off once what is typed is written: refused, its field says why, and editing stays on. */
	async function toggle() {
		if (!editing) editing = true;
		else if (!finish || (await finish())) editing = false;
	}

	function onWindowKey(e: KeyboardEvent) {
		if (e.key !== 'e' && e.key !== 'E') return;
		if (e.defaultPrevented) return;
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typingIn(e)) return;
		const on = eventTarget(e);
		if (on instanceof Element && on.closest('[role=menu], dialog')) return;
		e.preventDefault();
		inBackground(toggle());
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<button
	class={[`${className} edit-values`, { active: editing }]}
	onclick={() => inBackground(toggle())}
	aria-label={t('document.edit')}
	aria-pressed={editing}
	{@attach tooltip(() => t('document.editTitle'))}
>
	<IconPencil aria-hidden="true" />
</button>
