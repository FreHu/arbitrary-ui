<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type {
		CsvProblems,
		QuoteLine
	} from '@arbitrary-ui/core/infer/formats/csv';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows strips above a CSV table about what in its text is out of place: rows shown as written past a
	 * stray quote, the row whose quote is never closed (its last cell holding the rest of the file), rows
	 * with more fields than the header, rows after the header written again; or why a file named as CSV
	 * is shown as its text. Each names the
	 * lines. A line's path is a row of the CSV, whatever the document is shown as: `onreveal` finds it as
	 * one.
	 */
	let {
		problems,
		locale,
		onreveal
	}: {
		problems: CsvProblems;
		locale?: string;
		/** Shows the row at `path` in the source, `from` the button clicked; unset where the host has none to show. */
		onreveal?: (path: Path, from: Element) => void;
	} = $props();

	/** Counts the lines listed before "…and N more". */
	const SHOWN = 5;
	const count = (n: number) => formatCount(n, locale);
	/** Returns the path of a row of the table: under its field when details come before it. */
	const rowPath = (row: number) =>
		problems.table === undefined ? [row] : [problems.table, row];
	// A line number as shown in the editor beside it: 1502, not 1,502.
	const quoteAt = (q: QuoteLine) => ({
		path: rowPath(q.row),
		text: t('document.quoteLine', { line: String(q.line) })
	});
	const strays = $derived(problems.strayQuotes ?? []);
	const long = $derived(problems.longRows ?? []);
	const repeats = $derived(problems.repeatedHeaders ?? []);
	const more = (all: unknown[]) =>
		all.length > SHOWN ? all.length - SHOWN : undefined;
</script>

{#if strays.length}
	{@const rest = more(strays)}
	<PlacesStrip
		kind="stray-quotes"
		intro={t('document.strayQuotes', {
			count: strays.length,
			n: count(strays.length)
		})}
		places={strays.slice(0, SHOWN).map(quoteAt)}
		more={rest
			? t('document.strayQuotesMore', { count: rest, n: count(rest) })
			: undefined}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if problems.unclosedQuote}
	<PlacesStrip
		kind="unclosed-quote"
		intro={t('document.unclosedQuote')}
		places={[quoteAt(problems.unclosedQuote)]}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if problems.asText}
	{@const asText = problems.asText}
	<PlacesStrip
		kind="csv-as-text"
		intro={asText.line === undefined
			? t('document.csvAsTextNoRows')
			: t('document.csvAsText', {
					count: asText.header,
					n: count(asText.header)
				})}
		places={asText.row === undefined || asText.line === undefined
			? []
			: [quoteAt({ row: asText.row, line: asText.line })]}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if long.length}
	{@const rest = more(long)}
	<PlacesStrip
		kind="long-rows"
		intro={t('document.longRows', {
			count: long.length,
			n: count(long.length)
		})}
		places={long.slice(0, SHOWN).map((r) => ({
			path: rowPath(r.row),
			text: t('document.longRow', {
				line: String(r.line),
				count: r.fields,
				n: count(r.fields)
			})
		}))}
		more={rest
			? t('document.longRowsMore', { count: rest, n: count(rest) })
			: undefined}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if repeats.length}
	{@const rest = more(repeats)}
	<PlacesStrip
		kind="repeated-headers"
		intro={t('document.repeatedHeaders', {
			count: repeats.length,
			n: count(repeats.length)
		})}
		places={repeats.slice(0, SHOWN).map(quoteAt)}
		more={rest
			? t('document.repeatedHeadersMore', { count: rest, n: count(rest) })
			: undefined}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
