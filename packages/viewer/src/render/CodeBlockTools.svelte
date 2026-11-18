<script lang="ts">
	import IconWrapText from '~icons/lucide/wrap-text';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { onMount } from 'svelte';
	import { maximize, onTop } from './maximize';
	import MaximizeButton from './MaximizeButton.svelte';
	import { tooltip } from './tooltip';

	/**
	 * A code block's buttons, shown while a line is wider than the block: wrap its lines, fill the
	 * window with it (maximize.ts, as a table does; Esc restores). See code-blocks.ts.
	 */
	let {
		frame,
		pre
	}: {
		/** What fills the window: the block and these buttons. */
		frame: HTMLElement;
		pre: HTMLElement;
	} = $props();

	let overflowing = $state(false);
	let wrapped = $state(false);
	let maximized = $state(false);
	let shown: ReturnType<typeof maximize> | undefined;

	/** Wrapped, no line is wider: the buttons stay for as long as it is. */
	function measure() {
		if (!wrapped) overflowing = pre.scrollWidth > pre.clientWidth;
	}

	onMount(() => {
		const resized = new ResizeObserver(measure);
		resized.observe(pre);
		const changed = new MutationObserver(measure);
		changed.observe(pre, {
			childList: true,
			subtree: true,
			characterData: true
		});
		measure();
		shown = maximize(frame, false);
		return () => {
			resized.disconnect();
			changed.disconnect();
			shown?.update(false);
			shown?.destroy();
			pre.classList.remove('wrapped');
		};
	});

	function setWrapped(on: boolean) {
		wrapped = on;
		pre.classList.toggle('wrapped', on);
		measure();
	}

	/** Moving the frame takes the keyboard off its button: it goes back there. */
	function setMaximized(on: boolean) {
		maximized = on;
		shown?.update(on);
		frame.querySelector<HTMLElement>('.code-tools .fill')?.focus();
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 'Escape' || !maximized || e.defaultPrevented) return;
		if (!onTop(frame)) return;
		if ((e.target as Element).closest?.('input, select, textarea')) return;
		e.preventDefault();
		setMaximized(false);
	}}
/>

{#if overflowing || wrapped || maximized}
	<button
		class="code-tool"
		aria-pressed={wrapped}
		aria-label={t('value.codeWrap')}
		use:tooltip={t('value.codeWrapTitle')}
		onclick={() => setWrapped(!wrapped)}
	>
		<IconWrapText
			class="icon"
			aria-hidden="true"
		/>
	</button>
	<MaximizeButton
		class="code-tool fill"
		{maximized}
		label={t('value.codeMaximize')}
		title={t('value.codeMaximizeTitle')}
		onclick={() => setMaximized(!maximized)}
	/>
{/if}
