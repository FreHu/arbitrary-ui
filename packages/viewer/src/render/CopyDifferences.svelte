<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		jsonPatch,
		markdownOf,
		type Compared
	} from '@arbitrary-ui/core/infer/patch';
	import { copyText } from './clipboard';
	import { floating } from './floating';
	import { BUTTON } from './table-view';

	/**
	 * A comparison's "Copy differences…" button: what differs under its rules, as a Markdown list
	 * for a ticket or a JSON Patch (RFC 6902) from the first side to the second.
	 */
	let {
		compared
	}: {
		/** Worked out when asked for: a big comparison's patch costs nothing until then. */
		compared: () => Compared;
	} = $props();

	let at = $state<{ x: number; y: number }>();
	let button = $state<HTMLButtonElement>();

	function copy(as: 'markdown' | 'patch') {
		const c = compared();
		const text =
			as === 'markdown'
				? markdownOf(c.changes, c, c.columns)
				: `${JSON.stringify(jsonPatch(c.changes), null, 2)}\n`;
		at = undefined;
		void copyText(text, button);
	}
</script>

<button
	bind:this={button}
	class="au-copy-differences inline-flex shrink-0 items-center {BUTTON}"
	aria-expanded={at !== undefined}
	title={t('patch.copyTitle')}
	onclick={() => {
		if (at) at = undefined;
		else {
			const r = button!.getBoundingClientRect();
			at = { x: r.left, y: r.bottom + 4 };
		}
	}}
>
	{t('patch.copy')}
</button>
{#if at}
	<div
		use:floating={{ ...at, anchor: button, onclose: () => (at = undefined) }}
		class="fixed z-50 flex flex-col rounded-lg border border-line bg-surface py-1 text-xs shadow-lg"
		role="menu"
		aria-label={t('patch.menu')}
	>
		<button
			role="menuitem"
			class="px-3 py-1.5 text-left hover:bg-tint"
			onclick={() => copy('markdown')}
		>
			{t('patch.asMarkdown')}
		</button>
		<button
			role="menuitem"
			class="px-3 py-1.5 text-left hover:bg-tint"
			onclick={() => copy('patch')}
		>
			{t('patch.asJsonPatch')}
		</button>
	</div>
{/if}
