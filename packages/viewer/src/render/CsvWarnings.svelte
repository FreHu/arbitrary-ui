<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type {
		CsvProblems,
		QuoteLine
	} from '@arbitrary-ui/core/infer/formats/csv';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import type { CellChoices } from '../document/cell-choices';
	import PlacesStrip from './PlacesStrip.svelte';

	/**
	 * Shows strips above a CSV table about what in its text is out of place: rows shown as written past a
	 * stray quote, the row whose quote is never closed (its last cell holding the rest of the file), rows
	 * with more fields than the header, rows after the header written again, a first line read as data
	 * for want of a header; or why a file named as CSV is shown as its grid of cells. Each names the
	 * lines. A line's path is a row of the CSV, whatever the document is shown as: `onreveal` finds it as
	 * one.
	 */
	let {
		problems,
		header,
		locale,
		onreveal
	}: {
		problems: CsvProblems;
		/** Reads the first line as the header, from the strip that says it was read as data; unset, that strip names the option. */
		header?: CellChoices['header'];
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
	const more = (all: unknown[]) => {
		const rest = all.length - SHOWN;
		return rest > 0
			? t('document.andMore', { count: rest, n: count(rest) })
			: undefined;
	};
</script>

{#if strays.length}
	<PlacesStrip
		kind="stray-quotes"
		intro={t('document.strayQuotes', {
			count: strays.length,
			n: count(strays.length)
		})}
		places={strays.slice(0, SHOWN).map(quoteAt)}
		more={more(strays)}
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
{#if problems.asCells}
	{const asCells = $derived(problems.asCells)}
	<PlacesStrip
		kind="csv-as-cells"
		intro={asCells.line === undefined
			? t('document.csvAsCellsNoRows')
			: t('document.csvAsCells', {
					count: asCells.header,
					n: count(asCells.header)
				})}
		places={asCells.row === undefined || asCells.line === undefined
			? []
			: [quoteAt({ row: asCells.row, line: asCells.line })]}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
{#if long.length}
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
		more={more(long)}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
<!-- A guess to point out; not where an option says the first line is data. -->
{#if problems.noHeader && !header?.stated}
	<PlacesStrip
		kind="no-header"
		intro={header ? t('document.noHeaderGuessed') : t('document.noHeader')}
		places={[]}
		revealTitle={t('document.quoteLineTitle')}
		action={header && {
			label: t('document.useFirstLine'),
			onclick: header.toggle
		}}
	/>
{/if}
{#if repeats.length}
	<PlacesStrip
		kind="repeated-headers"
		intro={t('document.repeatedHeaders', {
			count: repeats.length,
			n: count(repeats.length)
		})}
		places={repeats.slice(0, SHOWN).map(quoteAt)}
		more={more(repeats)}
		revealTitle={t('document.quoteLineTitle')}
		{onreveal}
	/>
{/if}
