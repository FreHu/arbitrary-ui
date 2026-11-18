<script lang="ts">
	import IconTable from '~icons/lucide/table';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { escapeHtml } from '@arbitrary-ui/core/infer/escape-html';
	import { syntaxHtml } from '@arbitrary-ui/core/infer/highlight';
	import { compactJson } from '@arbitrary-ui/core/infer/json';
	import { sourceOf } from '@arbitrary-ui/core/infer/locate';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { copyText } from './clipboard';
	import { codeBlockTools } from './code-blocks';
	import { settings } from './context';
	import { decodedToggles } from './decoded';
	import { tooltip } from './tooltip';

	/**
	 * A value as the file writes it (`view: "code"`), coloured, in the frame markdown's code blocks
	 * have. Without the text (a masked or selected document, a host that has none) it is written
	 * out as JSON.
	 */
	let {
		value,
		path,
		ontable
	}: {
		value: unknown;
		path: Path;
		/** Shows it as a table again; unset, no button offers it. */
		ontable?: () => void;
	} = $props();

	const s = settings();
	const code = $derived(
		(s.text && sourceOf(s.text.text, path, s.text.format)) ?? {
			text: compactJson(value),
			language: 'json'
		}
	);
	const html = $derived(
		syntaxHtml(code.text, code.language) ?? escapeHtml(code.text)
	);
</script>

<div
	class="au-code-view code-frame"
	{@attach codeBlockTools}
>
	<!-- eslint-disable svelte/no-at-html-tags -- syntaxHtml's output: the text escaped, spans of ours around it -->
	<pre
		class="code-block source"
		{@attach (node) => {
			void html;
			return decodedToggles(node);
		}}>{@html html}</pre>
	<!-- eslint-enable svelte/no-at-html-tags -->
	<div class="code-tools">
		{#if ontable}
			<button
				class="code-tool"
				aria-label={t('value.showAsTable')}
				use:tooltip={t('value.showAsTableTitle')}
				onclick={ontable}
			>
				<IconTable
					class="icon"
					aria-hidden="true"
				/>
			</button>
		{/if}
		<button
			class="code-tool"
			onclick={(e) => {
				copyText(code.text, e.currentTarget);
			}}
		>
			{t('common.copy')}
		</button>
	</div>
</div>
