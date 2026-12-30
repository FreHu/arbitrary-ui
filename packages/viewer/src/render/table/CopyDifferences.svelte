<script lang="ts">
	import { tooltip } from '../tooltip.svelte.ts';
	import { below } from '../floating';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		markdownOf,
		patchText,
		type Compared
	} from '@arbitrary-ui/core/infer/patch';
	import { copyText } from '../clipboard';
	import ContextMenu from '../ContextMenu.svelte';
	import { BUTTON } from './table-view';
	import { settings } from '../context';

	/**
	 * Offers a comparison's "Copy differences…" button: what differs under its rules, as a Markdown list
	 * for a ticket or a JSON Patch (RFC 6902) from the first side to the second.
	 */
	let {
		compared
	}: {
		/** Works out the comparison when asked for: a big comparison's patch costs nothing until then. */
		compared: () => Compared;
	} = $props();

	const s = settings();
	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();

	function copy(as: 'markdown' | 'patch') {
		s.spellNumbers?.();
		const c = compared();
		// What the files hold that isn't compared at all, the notes above say too.
		c.leftOut = [...(c.leftOut ?? []), ...(s.rulesFrom?.leftOut ?? [])];
		const text =
			as === 'markdown'
				? markdownOf(c.changes, c, c.columns, c.expected)
				: patchText(c.changes);
		at = undefined;
		copyText(text, button);
	}
</script>

<button
	bind:this={button}
	class="au-copy-differences copy {BUTTON}"
	aria-haspopup="menu"
	aria-expanded={at !== undefined}
	{@attach tooltip(() => t('patch.copyTitle'))}
	onclick={() => (at = at ? undefined : below(button!))}
>
	{t('patch.copy')}
</button>
<!-- A menu as the others are: focus on its first choice, arrows between them, Esc closes. -->
{#if at}
	<ContextMenu
		{...at}
		anchor={button}
		label={t('patch.menu')}
		items={[
			{ label: t('patch.asMarkdown'), onclick: () => copy('markdown') },
			{ label: t('patch.asJsonPatch'), onclick: () => copy('patch') }
		]}
		onclose={() => (at = undefined)}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.copy {
			display: inline-flex;
			flex-shrink: 0;
			align-items: center;
		}
	}
</style>
