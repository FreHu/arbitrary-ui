// Writes the plain copy an exported page shows where scripts don't run: the document as text and tables, in
// HTML that needs no script and asks for no file. It is made from what the page carries, masked already, and
// from the views and the table state the page draws, so it can't show other values. What it leaves out, it says.
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import { selectQuery } from '@arbitrary-ui/core/infer/aui';
import { namedLeftOut } from '@arbitrary-ui/core/infer/left-out';
import { readAsShown } from '@arbitrary-ui/core/infer/shown-table';
import { clockText } from '@arbitrary-ui/core/infer/formula/fixed-clock';
import type { Token } from '@arbitrary-ui/core/infer/formats/token';
import { formatDate } from '@arbitrary-ui/core/infer/values/dates';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
import { tokenWorth } from '@arbitrary-ui/core/input/token-note';
import type { FileWarning } from '@arbitrary-ui/core/input/file-warnings';
import type { RenderSettings } from '../render/context';
import { settingsApart } from '../render/table/table-state.svelte';
import type { ExportedDoc } from './page';
import type { PlainChecks, PlainEmbeds } from './plain-markdown';
import { plainValue } from './plain-value';
import { aside, checkedHtml, PlainWriter } from './plain-writer';

/**
 * Styles the copy, under the page's own color scheme: its colors are the browser's for it. Its classes are
 * one letter, as each cell writes them out: `t` scrolls a table sideways, `n` is a number, `l` a long text,
 * `c` a comparison's cell that may wrap, `w` a warning, `m` a sentence of the page's own. An `i` stands for no value.
 */
const STYLE = `.plain{max-width:60rem;margin:auto;padding:1rem;font:1rem/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
.plain .t{overflow-x:auto;margin:.75rem 0}.plain table{border-collapse:collapse;font-size:.875rem;overflow-wrap:normal}
.plain th,.plain td{padding:.375rem .625rem;text-align:start;vertical-align:top;white-space:nowrap;border-bottom:1px solid #8884}
.plain td.c{white-space:normal}.plain .l{white-space:normal;min-width:16rem;max-width:20rem;overflow-wrap:anywhere}.plain .n{text-align:end;font-variant-numeric:tabular-nums}
.plain tfoot td{font-weight:600}.plain i{font:.92em ui-monospace,monospace;opacity:.65}.plain .m{font-size:.875rem;opacity:.8}.plain .w{padding:.5rem .75rem;border-inline-start:3px solid #c80;background:#c802}
.plain dt{font-size:.875rem;opacity:.8}.plain dd{margin:0 0 .75rem}.plain dd dl,.plain li dl{margin:.25rem 0;padding-inline-start:.75rem;border-inline-start:1px solid #8884}
.plain figure{margin:1rem 0}.plain figcaption{font-size:.875rem;opacity:.8}.plain blockquote,.plain .au-callout{margin:1rem 0;padding-inline-start:1rem;border-inline-start:3px solid #8886}.plain .au-callout-title{font-weight:600}
.plain pre{overflow-x:auto;white-space:pre-wrap}.plain .v{white-space:pre-wrap}
@media print{.plain .t{overflow:visible}.plain th,.plain td{white-space:normal;overflow-wrap:anywhere}.plain .l{min-width:0}}`;

/** Holds the document as the page carries it: masked, with what is wrong with its files. */
export type PlainDoc = Omit<ExportedDoc, 'nonFinite'>;

/** Writes what is wrong with the files, as the strips above the document say it. */
const warningHtml = (w: FileWarning) =>
	`<p class="w">${escapeHtml(
		[
			w.file ? `${w.file}: ${w.intro}` : w.intro,
			w.places.map((p) => p.text).join(' · '),
			w.more
		]
			.filter(Boolean)
			.join(' ')
	)}</p>`;

/** Says what a token is worth: when it starts and ends as dates, as nothing here knows the reader's clock. */
function tokenHtml(token: Token, format: FormatOptions): string {
	const date = (ms: number) => formatDate(new Date(ms), true, format);
	return `<p class="w">${escapeHtml(
		[
			t('document.token'),
			token.starts !== undefined
				&& t('plain.tokenStart', { date: date(token.starts) }),
			token.expires === null && t('document.tokenNoExpiry'),
			typeof token.expires === 'number'
				&& t('plain.tokenExpiry', { date: date(token.expires) }),
			tokenWorth(token)
		]
			.filter(Boolean)
			.join(' ')
	)}</p>`;
}

/** Writes the plain copy of `doc`, in the UI's current language. `embeds`: the files it embeds, as the page carries them, and `checks` what breaks their schemas. */
export function plainPage(
	doc: PlainDoc,
	embeds?: PlainEmbeds,
	checks?: PlainChecks
): string {
	const w = new PlainWriter(embeds, checks);
	const format: FormatOptions = {
		...doc.format,
		// Nothing here knows the reader's: the page's language writes the values, and dates in full.
		locale: doc.format.locale ?? doc.language,
		lasting: true,
		onclock: (moment) =>
			(w.clockRead = moment ? 'moment' : (w.clockRead ??= 'day'))
	};
	const at = doc.path ?? [];
	const read = readAsShown(doc.value, doc.auiOptions, doc.schemaOptions, at);
	const settings: RenderSettings = {
		...settingsApart({
			auiOptions: read.auiOptions,
			schemaOptions: doc.schemaOptions,
			format,
			root: read.doc,
			ids: read.ids,
			log: doc.log
		}),
		rulesFrom: doc.rulesFrom
	};
	const { part, token, warnings = [] } = doc;
	const heading = doc.auiOptions.$?.heading?.trim();
	const n = (count: number) => formatCount(count, uiLanguage());
	// Left in the options of a page whose query found nothing (exportedPart): the page says so.
	const query = selectQuery(doc.auiOptions, !!doc.markdown);
	const value =
		query && doc.value === null
			? aside(t('select.none', { query }))
			: plainValue(w, settings, { value: read.doc, path: at });
	// The page checks a document against its schema, and each embedded file against its own
	// (PlainWriter.schema), and marks what breaks them.
	const checked = !!doc.schema?.trim() && !doc.markdown;
	const found = checked ? doc.schemaChecked : undefined;
	return [
		`<style>${STYLE}</style><div class="plain">`,
		aside(t('document.exportPlainCopy')),
		heading ? `<h1>${escapeHtml(heading)}</h1>` : aside(doc.fileName ?? ''),
		part
			? `<p class="w">${escapeHtml(
					`${t('app.partShown', { n: n(part.shown), count: part.shown, total: n(part.total) })} ${t('app.partCounted')}`
				)}</p>`
			: '',
		doc.selected ? aside(t('plain.selected')) : '',
		...warnings.map(warningHtml),
		// The page marks each of these keys; nothing is marked here.
		doc.duplicates?.length
			? `<p class="w">${escapeHtml(
					t('plain.repeatedKeys', {
						keys: namedLeftOut(doc.duplicates.map((d) => d.key))
					})
				)}</p>`
			: '',
		found ? checkedHtml(found) : '',
		w.schema || (checked && !found) ? aside(t('plain.schema')) : '',
		token ? tokenHtml(token, format) : '',
		value,
		w.full ? aside(t('plain.rest')) : '',
		w.timed || token
			? aside(
					t('plain.timeZone', {
						zone:
							format.timeZone
							?? new Intl.DateTimeFormat().resolvedOptions().timeZone
					})
				)
			: '',
		w.clockRead && format.clock
			? aside(
					t('document.formulasAsOf', {
						when: clockText(format.clock, {
							moment: w.clockRead === 'moment',
							locale: format.locale,
							timeZone: format.timeZone
						})
					})
				)
			: '',
		'</div>'
	].join('');
}
