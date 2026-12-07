// Which file names are which kind of data: the one table every host and reader asks. Imports
// nothing but the extension helper, so scripts load it in plain Node. Plugins add their own kinds
// through `plugins.ts`, not here.
import { extensionOf } from '../input/file-name';

/** Names the reader a file's text goes to. */
export type ReaderKind =
	'json' | 'yaml' | 'toml' | 'delimited' | 'log' | 'xml' | 'markdown';

/**
 * Lists every extension the app reads by itself: its reader, and the MIME type the file picker
 * offers it under. JSON's variants (`json5`, `geojson`, `har`, `ipynb`) are read as JSON, and a
 * mistake in one is shown as one; a line-delimited file (`jsonl`, `ndjson`) is a log of records.
 */
const FILES: readonly (readonly [string, ReaderKind, string])[] = [
	['json', 'json', 'application/json'],
	['jsonc', 'json', 'application/json'],
	['json5', 'json', 'application/json'],
	['geojson', 'json', 'application/geo+json'],
	['har', 'json', 'application/json'],
	['ipynb', 'json', 'application/x-ipynb+json'],
	['yaml', 'yaml', 'application/yaml'],
	['yml', 'yaml', 'application/yaml'],
	['toml', 'toml', 'application/toml'],
	['csv', 'delimited', 'text/csv'],
	['tsv', 'delimited', 'text/tab-separated-values'],
	['log', 'log', 'text/plain'],
	['jsonl', 'log', 'application/x-ndjson'],
	['ndjson', 'log', 'application/x-ndjson'],
	// Serilog's compact JSON logs (CLEF), one event per line.
	['clef', 'log', 'application/x-ndjson'],
	['xml', 'xml', 'application/xml'],
	['rss', 'xml', 'application/xml'],
	['atom', 'xml', 'application/xml'],
	// Test results (Visual Studio's TRX, JMeter's JTL), .NET resources, translations (XLIFF).
	['trx', 'xml', 'application/xml'],
	['jtl', 'xml', 'application/xml'],
	['resx', 'xml', 'application/xml'],
	['xlf', 'xml', 'application/xml'],
	['xliff', 'xml', 'application/xml'],
	['md', 'markdown', 'text/markdown'],
	['markdown', 'markdown', 'text/markdown']
];

const KIND_OF = new Map(FILES.map(([ext, kind]) => [ext, kind]));

/** Finds the reader a name's extension calls for, or undefined for a name that isn't one the app reads by itself. */
export const readerKindOf = (name: string): ReaderKind | undefined =>
	KIND_OF.get(extensionOf(name));

/** Lists extensions a writer saves as XML or as CSV: JMeter's `.jtl` is CSV unless configured as XML. */
const XML_OR_CSV = new Set(['jtl']);

/** Tells whether a name's file may be XML or CSV, so its text decides which reader it goes to. */
export const isXmlOrCsvName = (name: string) =>
	XML_OR_CSV.has(extensionOf(name));

/** Tells whether a name says its file holds data the app reads by itself (a plugin's file types aren't counted). */
export const isDataName = (name: string) => KIND_OF.has(extensionOf(name));

/** Lists the picker's file types: each MIME type with its extensions, dot first (`.json`). */
export function pickerTypes(): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	for (const [ext, , mime] of FILES) (out[mime] ??= []).push(`.${ext}`);
	return out;
}
