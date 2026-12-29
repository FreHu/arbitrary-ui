<script lang="ts">
	import { formatList } from '@arbitrary-ui/core/i18n/intl';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type {
		HiddenText,
		HiddenTextKind
	} from '@arbitrary-ui/core/infer/markdown/hidden-texts';
	import { countFormatter, settings } from '../context';

	/**
	 * Says above a markdown file how many texts it holds that the page doesn't show, and shows them on a click: what an
	 * agent reads in the file, its reader can see.
	 */
	let {
		texts,
		shown,
		onshow
	}: {
		texts: readonly HiddenText[];
		/** Says they are shown now. */
		shown: boolean;
		onshow: (on: boolean) => void;
	} = $props();

	const COUNTED = {
		comment: 'value.markdownHiddenComments',
		footnote: 'value.markdownHiddenFootnotes',
		definition: 'value.markdownHiddenDefinitions',
		title: 'value.markdownHiddenTitles',
		fence: 'value.markdownHiddenFences',
		cell: 'value.markdownHiddenCells',
		html: 'value.markdownHiddenHtmls'
	} as const satisfies Record<HiddenTextKind, string>;

	const s = settings();
	const formatCount = countFormatter();
	const count = $derived(texts.length);
	const what = $derived(
		formatList(
			s.format.locale,
			'conjunction',
			(Object.keys(COUNTED) as HiddenTextKind[]).flatMap((kind) => {
				const of = texts.filter((x) => x.kind === kind).length;
				return of ? [t(COUNTED[kind], { count: of, n: formatCount(of) })] : [];
			})
		)
	);
</script>

{#if count}
	<div
		class="au-hidden-texts ask-note screen-only"
		role="note"
	>
		<p>
			{shown
				? t('value.markdownHiddenNoteShown', { what, count })
				: t('value.markdownHiddenNote', { what, count })}
		</p>
		<button
			class="secondary-button"
			onclick={() => onshow(!shown)}
		>
			{shown
				? t('value.markdownHiddenHide', { count })
				: t('value.markdownHiddenShow', { count })}
		</button>
	</div>
{/if}
