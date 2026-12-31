<script lang="ts">
	import IconWrapText from '~icons/lucide/wrap-text';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { onMount } from 'svelte';
	import {
		makeMaximizable,
		restoreOnEscape,
		toggleOnShortcut
	} from '../maximize.svelte.ts';
	import MaximizeButton from '../MaximizeButton.svelte';
	import { ICON_BUTTON } from '../table/table-view';
	import { tooltip } from '../tooltip.svelte.ts';

	/**
	 * Offers a code block's buttons, shown while a line is wider than the block: wrap its lines, fill the
	 * window with it (maximize.svelte.ts, as a table does; Esc restores). See code-blocks.ts.
	 */
	let {
		frame,
		pre,
		toolbar = false
	}: {
		/** Holds what fills the window: the block and these buttons. */
		frame: HTMLElement;
		pre: HTMLElement;
		/** Draws them as a table toolbar's buttons, fill the window always offered, as a table's is. */
		toolbar?: boolean;
	} = $props();
	const buttonClass = $derived(toolbar ? `${ICON_BUTTON} tool` : 'code-tool');

	let overflowing = $state(false);
	let wrapped = $state(false);
	let maximized = $state(false);
	let shown: ReturnType<typeof makeMaximizable> | undefined;

	/**
	 * Keeps the buttons for as long as a line is wider than the block; once wrapped, none is. Tells the
	 * styles how wide the block's scrollbar is, for the buttons to stand beside it.
	 */
	function measure() {
		if (!wrapped) overflowing = pre.scrollWidth > pre.clientWidth;
		frame.style.setProperty(
			'--code-bar',
			`${pre.offsetWidth - pre.clientWidth}px`
		);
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
		shown = makeMaximizable(frame, false, () => setMaximized(false));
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
		frame.querySelector<HTMLElement>('.fill')?.focus();
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (maximized) restoreOnEscape(e, frame);
		toggleOnShortcut(e, frame, () => setMaximized(!maximized));
	}}
/>

{#if overflowing || wrapped || maximized}
	<button
		class={[buttonClass, { on: toolbar && wrapped }]}
		aria-pressed={wrapped}
		aria-label={t('value.codeWrap')}
		{@attach tooltip(() => t('value.codeWrapTitle'))}
		onclick={() => setWrapped(!wrapped)}
	>
		<IconWrapText
			class="icon"
			aria-hidden="true"
		/>
	</button>
{/if}
{#if overflowing || wrapped || maximized || toolbar}
	<MaximizeButton
		class="{buttonClass} fill"
		{maximized}
		onclick={() => setMaximized(!maximized)}
	/>
{/if}
