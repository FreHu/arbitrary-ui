<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { QuoteLine } from '@arbitrary-ui/core/infer/csv';
	import type { Path } from '@arbitrary-ui/core/infer/hints';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows strips above a CSV table about quotes out of place: rows shown as written past a stray quote,
	 * and the row whose quote is never closed, its last cell holding the rest of the file. Each names
	 * the lines the quotes are on.
	 */
	let {
		strayQuotes = [],
		unclosedQuote,
		locale,
		onreveal
	}: {
		strayQuotes?: QuoteLine[];
		unclosedQuote?: QuoteLine;
		locale?: string;
		/** Shows the row at `path` in the source, `from` the button clicked; unset where the host has none to show. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();

	/** Counts the lines listed before "…and N more". */
	const SHOWN = 5;
	const count = (n: number) => formatCount(n, locale);
	// A line number as the editor beside it writes it: 1502, not 1,502.
	const place = (q: QuoteLine) => ({
		path: [q.row],
		text: t('document.quoteLine', { line: String(q.line) })
	});
	const strays = $derived(strayQuotes.slice(0, SHOWN).map(place));
	const more = $derived(strayQuotes.length - strays.length);
</script>

{#if strayQuotes.length}
	<PlacesStrip
		kind="stray-quotes"
		intro={t('document.strayQuotes', {
			count: strayQuotes.length,
			n: count(strayQuotes.length)
		})}
		places={strays}
		more={more > 0
			? t('document.strayQuotesMore', { count: more, n: count(more) })
			: undefined}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if unclosedQuote}
	<PlacesStrip
		kind="unclosed-quote"
		intro={t('document.unclosedQuote')}
		places={[place(unclosedQuote)]}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
