<script lang="ts">
	/**
	 * Shows, in the top bar, where the data editor's cursor rests: a path into the data, or a markdown
	 * document's place by its headings. A click copies the path.
	 */
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
	import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
	import { copyText } from '@arbitrary-ui/viewer/render/clipboard';
	import { markdownPlaceName } from '@arbitrary-ui/viewer/render/markdown/markdown-names';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import './top-bar.css';

	let {
		path,
		value,
		locale
	}: {
		path: Path;
		/** Holds the document, which names a markdown place by its headings. */
		value: unknown;
		locale?: string;
	} = $props();

	const at = $derived(pathPattern(path));
	const named = $derived(
		value instanceof MarkdownDoc
			? markdownPlaceName(value, path, (p) =>
					typeof p === 'number'
						? t('find.item', { n: formatCount(p + 1, locale) })
						: p
				)
			: undefined
	);
</script>

<button
	class={['icon-button top-bar-text cursor-path', { named }]}
	{@attach tooltip(() =>
		named ? t('app.cursorSectionTitle', { path: at }) : t('app.cursorPathTitle')
	)}
	onclick={(e) => {
		copyText(at, e.currentTarget);
	}}
>
	{named ?? at}
</button>

<style>
	@layer reset, base, components;
	@layer components {
		.cursor-path {
			min-width: 0;
			padding: 0 0.25rem;
			/* A markdown document's place, by its headings. */
			&.named {
				font-family: var(--font-sans);
			}
		}
	}
</style>
