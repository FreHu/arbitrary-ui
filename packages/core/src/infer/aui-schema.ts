// Defines the JSON Schema of aui files, which the web app's editor and VS Code validate and complete against.
import type { ClockReading } from './durations';
import { isPlainObject } from './guards';
import {
	DAY,
	MAX_WIDTH,
	MAX_CARDS_PER_ROW,
	PAGE_SIZES,
	TEXT_STYLES,
	type ChartKind,
	type ColorScale,
	type EMPTY_KINDS,
	type Ellipsis,
	type GroupPeriod,
	type FieldOptions,
	type Mask,
	type NamedTone,
	TILE_ICONS,
	type TileIcon,
	type TileSize,
	type SourceUnit
} from './aui';
import { MAX_DECIMALS } from './number-format';
import type { Aggregate } from './table';
import type { DateFormat } from './values';
import { pluginViews, valueKinds } from '../plugins';

/** Pairs one value of an option with fixed values with what it does, in markdown. */
type Choice = readonly [value: string | boolean, text: string];

const plainText = (markdown: string) => markdown.replaceAll('`', '');

/**
 * Describes an option with fixed values, each explained: the editor shows a suggested value's own line
 * beside it, and a written one's on hover. `description` lists them all, for tools that read
 * only that.
 */
function choices(intro: string, values: readonly Choice[]) {
	const shown = (v: Choice[0]) => JSON.stringify(v);
	// One line joined by semicolons: each part's own period would read ".;".
	const part = (text: string) => plainText(text).replace(/\.$/, '');
	return {
		enum: values.map(([v]) => v),
		description: `${[part(intro), ...values.map(([v, t]) => `${shown(v)}: ${part(t)}`)].join('; ')}.`,
		markdownDescription: [
			intro,
			'',
			...values.map(([v, t]) => `- \`${shown(v)}\`: ${t}`)
		].join('\n'),
		enumDescriptions: values.map(([, t]) => plainText(t)),
		markdownEnumDescriptions: values.map(([, t]) => t)
	};
}

/** Matches quoted names and JSON in a description, to set them as code: `"amount"`, `{ "by": "amount" }`. */
const QUOTED = /[{[][^{}[\]]*"[^{}[\]]*[}\]]|"[^"\n]*"/g;
const codeSpans = (text: string) => text.replace(QUOTED, (m) => `\`${m}\``);

/**
 * Adds to the schema a markdown version of each description, its quoted names and JSON as code, where
 * it has none of its own. Read when asked, so the plugins' formats and views are in it.
 */
function withMarkdown<T>(schema: T): T {
	if (Array.isArray(schema)) return schema.map(withMarkdown) as T;
	if (!isPlainObject(schema)) return schema;
	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(schema))
		out[k] = k === 'enum' || k.endsWith('escriptions') ? v : withMarkdown(v);
	if (typeof out.description === 'string' && !out.markdownDescription)
		out.markdownDescription = codeSpans(out.description);
	return out as T;
}

const TEXT_STYLE_CHOICES: Choice[] = [
	...TEXT_STYLES.filter((s) => /^h\d$/.test(s)).map((s): Choice => [
		s,
		`A heading, level ${s[1]}`
	]),
	['bold', 'Bold'],
	['italic', 'Italic'],
	['underline', 'Underlined']
];
const textStyles = () => choices('A style.', TEXT_STYLE_CHOICES);

/**
 * Describes a text an aui file words for readers: one for every language, or one per culture, the
 * reader's region first, then their language, then English.
 */
const wording = (description: string) => ({
	description,
	anyOf: [
		{ type: 'string', description: 'The text in every language.' },
		{
			type: 'object',
			description:
				'The text by language, e.g. { "en": "Amount", "cs": "Částka" }: a reader gets their region\'s ("cs-CZ"), else their language\'s ("cs"), else the English one.',
			propertyNames: { pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' },
			additionalProperties: { type: 'string' }
		}
	]
});

/** Describes each option of FieldOptions for the schema: a missing or extra one is a type error. */
const OPTION_PROPERTIES = {
	label: wording(
		'The name shown for the field or column instead of its key, which shows humanized otherwise ("orderNumber" as "Order Number").'
	),
	heading: {
		type: 'string',
		description:
			'On "$" only: the document\'s heading, big above everything, and an exported page\'s title (in the app, its file name too; the command line\'s --title overrides it). Not the same as "title".'
	},
	select: {
		type: 'string',
		description:
			'On "$" only: a JSONPath query (RFC 9535), and only what it finds shows, e.g. "$.data.products" or "$..orders[?@.total > 100]". One match shows as that value, still at its place in the document: other options name it by its paths in the document ("$.data.products[].price"). Several show as a list of them, a document of its own, which other options name from "$" ("$[*].price"); field names apply either way. Nothing found, or a query that isn\'t JSONPath, says so in place of the document. Exports carry the whole document and select again when opened; the command line\'s --select (or this option, there) carries only the selection.'
	},
	title: {
		type: 'string',
		description:
			'The field whose value names these objects in one-line summaries, e.g. "method" for payments: on a field holding them, its collapsed section\'s summary; on a column holding them, its cells; on the table, its items in a scatter plot or graph. Unset, a name-like field wins (name, displayName…), then a code (orderNumber, sku), then an id, then a category.'
	},
	hidden: {
		type: 'boolean',
		description:
			'true: do not show this field; an exported page still carries it (see "mask"). A table column starts hidden and stays in the column list, so the reader can show it. In a table of 50 items or more, a column fewer than 1 in 20 items fill starts hidden; false shows it.'
	},
	pinned: choices(
		'On a column: keep it at an edge while the table scrolls sideways. Without it a column scrolls with the rest, but for a comparison\'s key column, which starts pinned at the start. A `"detail"` column is never pinned.',
		[
			['start', 'At the edge the table starts from: the left'],
			['end', 'At the edge the table ends at: the right']
		]
	),
	detail: {
		type: 'boolean',
		description:
			'On a column: show it in full on a line of its own under each row, across the table, instead of as a column (a description, a message). Search, sort and filters still use it.'
	},
	cards: {
		type: 'boolean',
		description:
			'On the table: true shows every column below its row, so each item reads as a card of fields, as the column chooser\'s Show as cards does. A column\'s own "detail": false keeps it a column.'
	},
	cardsPerRow: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_CARDS_PER_ROW,
		description:
			'On the table, with cards: at most this many cards side by side; a narrow pane fits fewer. Unset, one.'
	},
	get format() {
		return choices(
			"Force how a value is formatted, in place of what its key and value suggest; ignored for a value that can't be shown that way, and for an empty one.",
			[
				[
					'text',
					'As written, wrapping, nothing detected: JSON in a string stays a string'
				],
				['plain', 'As written in the code font on one line: an ID, a code'],
				['number', 'Grouped digits'],
				[
					'money',
					'With the `"currency"` option, else the item\'s currency field, else a code the key ends in (`priceUsd`)'
				],
				['percent', '`0.15` and `15` both show as 15%'],
				['bytes', 'A number of bytes as KB, MB…'],
				[
					'duration',
					'A number in the unit `"sourceUnit"` names, else as milliseconds, or an ISO 8601 duration string (`PT3M`)'
				],
				[
					'date',
					'A date string, or a number as Unix seconds or milliseconds; shown as `"dateFormat"` says'
				],
				['chip', 'A colored label (see `"tones"`)'],
				[
					'bool',
					'A yes/no mark: `false`, `0`, `no`, `off` and `""` read no, anything else yes'
				],
				['url', 'An http(s) link'],
				[
					'image',
					'Base64, a data URI, or an http(s) URL, which shows as a link until the reader turns on web media'
				],
				['email', 'A mailto link'],
				['color', 'A CSS color with its swatch'],
				['json', 'A string holding JSON, shown as the structure'],
				['markdown', 'A string rendered as markdown'],
				[
					'code',
					'In the code font; CSS, HTML, XML, SQL and other known languages as a laid-out block'
				],
				...valueKinds()
					.filter((k) => k.fromOptions)
					.map((k): Choice => [k.kind, k.description ?? ''])
			]
		);
	},
	linkTemplate: {
		type: 'string',
		pattern: '^(?:https?://|(?![a-zA-Z][a-zA-Z0-9+.-]*:|[/\\\\])).*[{]value[}]',
		description:
			'Make each value the key matches a link: {value} is the value as written, encoded, e.g. "https://store.steampowered.com/app/{value}". A path without a scheme ("{value}", "docs/{value}.md") links to a file beside the data, which the app opens, the value\'s slashes kept as folders. The value still shows as it would; null, an empty string and structures get no link, and neither does a value shown as a chip or an image. Only an http(s) URL or a path counts, a path climbing out with .. gets no link, a template without {value} is ignored, and nothing is fetched until the link is clicked.'
	},
	language: {
		type: 'string',
		description:
			'With "format": "code": the code\'s language by its file extension, e.g. "ts" or "css", taken as said rather than guessed from the text. CSS, HTML, XML and SQL are colored; any other is laid out as written.'
	},
	linkUnless: {
		type: 'string',
		description:
			'With "linkTemplate": the column that says an item gets no link, where its value is true, e.g. a file the app can\'t open.'
	},
	text: {
		anyOf: [
			textStyles(),
			{
				type: 'array',
				items: textStyles(),
				minItems: 1
			}
		],
		description:
			'Set a simple value as markdown would: h1–h6 a heading (in an object, it takes the field\'s row without its name; in a table cell it only looks like one), bold, italic, underline; a list combines them, one heading level at most, e.g. ["h2", "bold"]. Chips keep their own size.'
	},
	ellipsis: choices(
		'Where a table cell too narrow for its value puts the "…". Unset, paths and IDs get `"middle"` and other text wraps.',
		[
			['middle', 'Keeps the end: a file name, an ID (`3f2a8c4e-…41ab07`)'],
			['end', 'Keeps the start'],
			['none', 'Wraps the whole value']
		] satisfies [Ellipsis, string][]
	),
	currency: {
		type: 'string',
		description:
			'ISO 4217 code for money, e.g. "EUR". A number with it shows as money. It wins over a currency field in the item (currency, currencyCode, currency_code, curr, ccy), so leave it out when items name their own.'
	},
	sourceUnit: choices(
		'What a number counts, which the data rarely says. Without it, a number under a key that only says `duration`, a percentage of 1 or less, or a bare bitrate shows as written, its column heading marked.',
		[
			['ms', 'A duration in milliseconds'],
			['s', 'A duration in seconds: `90` reads 1:30'],
			['min', 'A duration in minutes'],
			['h', 'A duration in hours'],
			['fraction', 'A percentage as a fraction: `0.15` reads 15%'],
			['percent', 'A percentage as written: `15` reads 15%'],
			['bps', "A bitrate in bits per second, as ffprobe's `bit_rate` gives it"],
			[
				'kbps',
				"A bitrate in kilobits per second, as Subsonic's `bitRate` gives it: `320` reads 320 kb/s"
			],
			['Mbps', 'A bitrate in megabits per second'],
			[
				'bp',
				'Basis points: `30` reads 30 bp, with 0.30% on hover. Without it, a bare `bp` key may be base pairs, so it shows bp without the percent.'
			]
		] satisfies [SourceUnit, string][]
	),
	decimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			'Fixed digits after the decimal point for numbers, money and percentages; not bytes or durations.'
	},
	sourceDecimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			"The digits after the decimal point the numbers are written with (1004.40 has 2), which they keep, and so do their totals and chart labels. A CSV's or markdown table's column whose numbers all have the same digits after the point states it. Money and prices keep at least the digits they would anyway (a price 12.5 still reads 12.50); percentages, bytes and durations go by their own rules; decimals wins over it."
	},
	multiplier: {
		type: 'number',
		description:
			'Multiply every number by this before showing it, for a column written in thousands or 万元: 10000 reads 1,234 as 12,340,000. The tooltip keeps the value as the data has it, and totals scale with it.'
	},
	get view() {
		return choices(
			"Force how a structure is laid out; one that can't be laid out that way shows as detected.",
			[
				['auto', 'As detected'],
				['table', 'One row per item or key'],
				[
					'pivot',
					'`{ a: {…}, b: {…} }` as one row per inner key with a column for each of `a`, `b`, differences highlighted'
				],
				['list', "A list's items one under another"],
				['object', 'Fields and their values'],
				['chips', 'A list of simple values as chips'],
				[
					'tiles',
					'A list of objects as tiles in a grid, as a file manager shows icons: each named by its `"title"` field, with a picture it holds or the icon its `"icons"` option gives'
				],
				[
					'json',
					"Written out as JSON, colored, with Copy, whatever the file's format"
				],
				[
					'code',
					'As the file writes it, comments and spacing kept, colored, with Copy: a markdown table as its pipes. A masked or selected document shows JSON instead.'
				],
				[
					'graph',
					'Draws a table\'s items as links between its `"from"` and `"to"` columns, above the table'
				],
				[
					'diff',
					'On an object of exactly two lists of items (`{ "before": […], "after": […] }`): one table of what was added, removed and changed, items matched by a key column'
				],
				...pluginViews()
					.filter((v) => v.fromOptions)
					.map((v): Choice => [v.name, v.description ?? ''])
			] satisfies Choice[]
		);
	},
	columns: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: the only columns it has, in this order; the others are gone, from the column list too (to keep them, use "order"; to start one hidden, "hidden" on it). A dotted path ("customer.name") pulls a nested field up as a column. With it, "order" is ignored.'
	},
	add: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: nested fields to pull up as columns, e.g. "customer.name", each beside the field it comes from; unlike "columns", the others still show.'
	},
	unnest: {
		type: 'array',
		items: { type: 'string', minLength: 1 },
		minItems: 1,
		description:
			'On the table: one item per object of its nested lists, named in turn, e.g. ["departments", "projects"] for an item per project; each item starts with the parents it sits under.'
	},
	width: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_WIDTH,
		description:
			'On a column: its width in pixels, as dragging its edge sets it.'
	},
	order: {
		type: 'array',
		items: { type: 'string' },
		description:
			'On the table: the columns to lead with, in this order; the ones it leaves out follow instead of going, unlike "columns".'
	},
	description: {
		type: 'string',
		description:
			"What the field means, on hover over its name or its column's heading."
	},
	expected: {
		type: 'object',
		additionalProperties: {
			type: 'object',
			additionalProperties: {
				type: 'object',
				properties: {
					from: {
						description: 'The value before the change, as the data writes it.'
					},
					to: { description: 'The value after it.' },
					note: { type: 'string', description: 'Why the change is expected.' }
				},
				required: ['from', 'to'],
				additionalProperties: false,
				description: 'The expected change to this field.'
			},
			description: 'The expected changes to one item, by field.'
		},
		description:
			'On a comparison: the changes a reviewer expects, by each item\'s key, then by field, e.g. { "E17": { "salary": { "from": 3000, "to": 3300, "note": "Raise, HR ticket 412." } } }. A change that matches one exactly shows as expected and doesn\'t count; any other change to that value does. The preview adds them from a changed value\'s menu.'
	},
	notes: {
		type: 'object',
		additionalProperties: {
			oneOf: [
				{ type: 'string', description: 'A note on the whole item.' },
				{
					type: 'object',
					additionalProperties: {
						type: 'string',
						description: 'A note on the item’s value of this field.'
					},
					description: 'Notes on the item’s values, by field.'
				}
			],
			description: 'The note on one item, under its key.'
		},
		description:
			'On a list: notes on its items, by each item\'s key, the field whose values are all different, such as an ID. A text for the item, or a text per field, e.g. { "E09": "Left on 31 October.", "E17": { "salary": "Raise from October." } }. The preview adds them from a value\'s menu.'
	},
	pageSize: {
		type: 'integer',
		minimum: PAGE_SIZES.min,
		maximum: PAGE_SIZES.max,
		description:
			"On the table or tiles: items per page. Unset, the reader's Items per page, else 25 (tiles 100)."
	},
	pager: choices(
		"On the table or tiles: where the page buttons sit, whatever the reader's display settings say. Unset, as they say.",
		[
			['top', 'Above the table'],
			['bottom', 'Below the table, the item count shown even on one page'],
			['both', 'Above and below'],
			[
				'none',
				'No pages: every item in one table, only those on screen drawn, as a file list scrolls. Tables only: tiles still page.'
			]
		]
	),
	collapsed: {
		type: 'boolean',
		description:
			"On a field holding a list or object: true starts its section closed, false open. Unset, the document's top two levels start open and deeper ones closed."
	},
	dateFormat: choices("How dates show. Unset, as the reader's settings say.", [
		['auto', 'The date, and its time when the value has one'],
		['date', 'The date only'],
		['datetime', 'The date and the time'],
		['time', 'The time only'],
		['month', 'The month and year only: `Jan 2026`'],
		['relative', '"3 days ago", the exact date on hover'],
		['iso', 'As ISO 8601: `2024-03-05T14:30:00Z`']
	] satisfies [DateFormat, string][]),
	sourceClock: choices(
		'What a two-part clock under a duration counts. Without it, such a clock shows as written, unless a clock with hours in its column (`1:00:00` beside `45:00`) shows the column is `m:ss`.',
		[
			['h:mm', "Hours and minutes: a flight's `2:15`, a timesheet's `7:30`"],
			['m:ss', "Minutes and seconds: a track's `3:45`"]
		] satisfies [ClockReading, string][]
	),
	sourceZone: {
		type: 'string',
		description:
			'The IANA time zone a date-time without an offset was written in, e.g. "UTC" for Python\'s utcnow() or "Europe/Prague" for a local MySQL DATETIME. With it, such a time shows in the reader\'s zone and can read "3 hours ago"; without it, it shows as written, as its moment is unknown.'
	},
	aggregate: choices('On a column: the total in the footer row.', [
		['count', 'How many items hold a value'],
		['distinct', 'How many different values'],
		['sum', 'The sum'],
		['avg', 'The average'],
		['min', 'The lowest, in the order the column sorts in: dates and text too'],
		[
			'max',
			'The highest, in the order the column sorts in: dates and text too'
		],
		['median', 'The middle value: half the items lie below it. Dates too.'],
		[
			'stdev',
			'The sample standard deviation (n − 1), as Excel’s STDEV.S: how far values lie from the average, in the column’s unit'
		],
		['range', 'The highest less the lowest'],
		[
			'p90',
			'The value 90 % of the items lie at or below (Excel’s PERCENTILE.INC); needs 10 values'
		],
		['p95', 'The value 95 % of the items lie at or below; needs 20 values'],
		['p99', 'The value 99 % of the items lie at or below; needs 100 values']
	] satisfies [Aggregate, string][]),
	mask: choices(
		'Hide the value itself, in the data and not only on screen: search, copies, charts and exported pages get only the mask. A list or object is redacted whole.',
		[
			['redact', 'A fixed-length `••••••••`, however long the value was'],
			[
				'ends',
				'The last letters and digits, a quarter of them and at most 4, separators kept: `•••• •••• •••• 4242`'
			],
			['prefix', "A secret's kind and first few characters: `sk_live_51Hx…`"],
			[
				'email',
				"The first letter and the domain: `j•••@example.com`; a value that isn't an email is redacted"
			]
		] satisfies [Mask, string][]
	),
	scale: choices('On a number column: color it by value.', [
		['shade', 'Light to dark, low to high'],
		['bar', 'A bar behind the value, from zero'],
		['diverge', 'Red below zero, blue above']
	] satisfies [ColorScale, string][]),
	range: {
		type: 'array',
		items: { type: 'number' },
		minItems: 2,
		maxItems: 2,
		description:
			"On a number column: the values its color scale runs between, low to high: [1, 5] for a rating. Unset, the column's lowest and highest."
	},
	convert: {
		type: 'object',
		description:
			'On a money column whose items use different currencies: adds a column beside it in one currency (key "<column>_<to>", e.g. "amount_EUR") that totals, sorts and charts; the original stays, and its "aggregate" moves to the new column. Needs "rate" or "rates". Items already in "to" need no rate; items that can\'t be converted are left out of totals.',
		additionalProperties: false,
		properties: {
			to: {
				type: 'string',
				description: 'The ISO 4217 currency to convert to, e.g. "EUR".'
			},
			rate: {
				type: 'string',
				description:
					'The field on each item holding its exchange rate; the amount is multiplied by it.'
			},
			divide: {
				type: 'boolean',
				description:
					'With "rate": divide by it instead, for a rate given as units per "to" currency.'
			},
			rates: {
				type: 'object',
				additionalProperties: { type: 'number' },
				description:
					'A fixed table keyed by the currency the item\'s currency field names (currency, currencyCode, currency_code, curr, ccy): 1 unit of it is this many units of "to", e.g. { "CZK": 0.04 }.'
			}
		}
	},
	tileSize: choices(
		'On a list with "view": "tiles": how big its tiles are; unset, medium.',
		[
			['small', 'Small: many to a row, small icons'],
			['medium', 'Medium'],
			['large', 'Large: pictures big enough to tell apart']
		] satisfies [TileSize, string][]
	),
	badge: {
		type: 'string',
		description:
			'On a list with "view": "tiles": the field whose value, where an item has one, marks its tile with a small icon (that field\'s "icons" option) and a name on hover (its "values" option), e.g. "state" with { "gone": "alert" }.'
	},
	icons: {
		type: 'object',
		additionalProperties: choices(
			'The icon of the tiles with this value.',
			TILE_ICONS.map((i) => [i, i] as [TileIcon, string])
		),
		description:
			'On a column, with "view": "tiles" on the list: the icon an item\'s tile shows for each value of it, e.g. { "folder": "folder", "json": "file-json" }; a tile whose item holds a picture shows the picture instead.'
	},
	tones: {
		type: 'object',
		additionalProperties: choices('The color of the chips with this value.', [
			['good', 'Good news: paid, done'],
			['bad', 'Bad news: failed, cancelled'],
			['warn', 'Needs a look: on hold, overdue'],
			['neutral', 'Neither: a draft, unknown']
		] satisfies [NamedTone, string][]),
		description:
			'The color per value of a value shown as a chip or a yes/no mark, e.g. { "on hold": "warn" }; on other values it does nothing, so add "format": "chip".'
	},
	scatter: {
		type: 'object',
		additionalProperties: false,
		required: ['x', 'y'],
		properties: {
			x: { type: 'string', description: 'Number column across.' },
			y: { type: 'string', description: 'Number column up.' },
			color: {
				type: 'string',
				description: 'Column the dots are colored by.'
			},
			quadrants: {
				oneOf: [
					{ const: true },
					{
						type: 'array',
						items: { type: 'string' },
						minItems: 4,
						maxItems: 4
					}
				],
				description:
					'Splits the plot into four, each dot named (by "title"): true, or the quarters\' names, top right, top left, bottom left, bottom right, e.g. ["Build now", "Toys", "Drop", "Chores"].'
			},
			split: {
				type: 'object',
				additionalProperties: false,
				properties: {
					x: { type: 'number', description: 'Where across the plot splits.' },
					y: { type: 'number', description: 'Where up the plot splits.' }
				},
				description:
					'With "quadrants": where each axis splits; unset, the middle of the scale its values are on (0–1, 1–5, 0–10, 0–100), else of their range.'
			}
		},
		description:
			'On the table: its items as dots above it, one number column against another; with "quadrants", a quadrant chart.'
	},
	values: {
		type: 'object',
		additionalProperties: wording('What the value reads as.'),
		description:
			'What a value reads as, e.g. { "P": "Paid" }, or in each language, { "P": { "en": "Paid", "cs": "Zaplaceno" } }; the value itself shows on hover, and "tones" and CSS still match it.'
	},
	groupBy: {
		type: 'string',
		description:
			'On the table: the column it opens grouped by, one group per value. "chart", "measure" and "split" need it.'
	},
	tree: {
		type: 'string',
		description:
			'On the table: the column whose /-separated paths ("docs/setup.md") nest its items as a tree, each folder a line that opens and shuts, each item named by its last segment; a button switches between the tree and the flat table.'
	},
	period: choices(
		'With `"groupBy"` naming a date column: the period each group spans, in the time zone the dates are shown in; the chart above draws one bar or point per period, in time order. Unset, the period that gives a handful to a few dozen groups over the dates\' span (day up to 45 days, week up to 26 weeks, month up to 4 years, quarter up to 12, then year). Ignored unless the grouped column holds dates.',
		[
			['day', 'A calendar day'],
			['week', 'An ISO week, starting on Monday'],
			['month', 'A calendar month'],
			['quarter', 'A quarter of the year'],
			['year', 'A calendar year'],
			[
				'exact',
				'Each distinct value its own group, as a column of text groups; the chart\'s bars sorted by size, and `"line"` draws as bars'
			]
		] satisfies [GroupPeriod, string][]
	),
	sort: {
		anyOf: [
			{ type: 'string', minLength: 1 },
			{
				type: 'object',
				additionalProperties: false,
				required: ['by'],
				properties: {
					by: {
						type: 'string',
						minLength: 1,
						description: 'The column.'
					},
					dir: choices('Ascending unless `"desc"`.', [
						['asc', 'Ascending: A to Z, low to high, oldest first'],
						['desc', 'Descending: Z to A, high to low, newest first']
					])
				}
			}
		],
		description:
			'On the table: the column it opens sorted by, "amount" (ascending), or { "by": "amount", "dir": "desc" }.'
	},
	filter: {
		anyOf: [
			{
				type: 'array',
				items: { type: ['string', 'number', 'boolean', 'null'] },
				description: 'The values to keep; null keeps empty cells.'
			},
			{ const: 'duplicates', description: 'Items whose value repeats.' },
			{
				const: 'empty',
				description: 'Empty cells: no such field, null or "".'
			},
			{ const: 'notEmpty', description: 'Cells that hold a value.' },
			{
				type: 'object',
				additionalProperties: false,
				minProperties: 1,
				properties: {
					min: { type: 'number', description: 'Numbers from.' },
					max: { type: 'number', description: 'Numbers up to.' },
					from: {
						type: 'string',
						pattern: DAY.source,
						description: 'Days from, as yyyy-mm-dd.'
					},
					to: {
						type: 'string',
						pattern: DAY.source,
						description: 'Days up to, as yyyy-mm-dd.'
					},
					except: {
						type: 'array',
						items: { type: ['string', 'number', 'boolean', 'null'] },
						description: 'Values, numbers or days to leave out.'
					},
					contains: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keep values containing any of these, ignoring case.'
					},
					equals: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keep values equal to any of these, ignoring case.'
					},
					empty: {
						type: 'array',
						items: choices('A kind of empty cell.', [
							['missing', 'No such field'],
							['null', '`null`'],
							['emptyString', 'An empty string, `""`']
						] satisfies [(typeof EMPTY_KINDS)[number], string][]),
						minItems: 1,
						uniqueItems: true,
						description: 'Keep empty cells of these kinds.'
					}
				}
			}
		],
		description:
			'On a column: what the table opens filtered to; the reader can change or clear it. Values to keep (["paid", "shipped"]), { "min", "max" }, { "from", "to" }, { "except": [...] }, { "contains": [...] }, { "equals": [...] }, "duplicates", "empty" (an empty cell of any kind), "notEmpty", or { "empty": [...] } with the kinds of empty to keep: "missing" (no such field), "null", "emptyString" (""). "contains" and "equals" stand alone; "except" stands alone or with a number or day range.'
	},
	chart: choices(
		'On the table, with `"groupBy"`: the chart above the groups.',
		[
			['bars', 'Bars, as columns when grouped by date'],
			['line', 'A line, when grouped by date; otherwise bars'],
			['pie', "Each group's share of the whole"],
			[
				'treemap',
				"Each group's share of the whole as a rectangle sized by it: every group, however many, the biggest first"
			],
			[
				'spread',
				'Each group\'s values as a box plot: the `"measure"` column\'s'
			]
		] satisfies [ChartKind, string][]
	),
	measure: {
		anyOf: [
			{ type: 'string' },
			{
				type: 'object',
				additionalProperties: false,
				required: ['column', 'currency'],
				properties: {
					column: {
						type: 'string',
						minLength: 1,
						description: 'The number column.'
					},
					currency: {
						type: 'string',
						minLength: 1,
						description:
							'The currency whose amounts alone it takes, e.g. "EUR".'
					}
				}
			}
		],
		description:
			'On the table, with "groupBy": the number column whose sum per group the chart shows, whether or not the table totals it; unset, the chart counts items. For "spread", the number column whose values it spreads. A column of amounts in several currencies takes one currency\'s alone: { "column": "amount", "currency": "EUR" }.'
	},
	split: {
		type: 'string',
		description:
			'On the table, with "groupBy" and a bars or line chart: the column whose values stack each bar or split the line, one with 2 to 12 values.'
	},
	from: {
		type: 'string',
		description:
			'On the table, with "view": "graph" and "to": the column holding one end of each item\'s link, e.g. "origin".'
	},
	to: {
		type: 'string',
		description:
			'On the table, with "view": "graph" and "from": the column holding the other end, e.g. "destination".'
	},
	compare: {
		description:
			'How files opened together, or a "pivot" or "diff" view, compare what this key matches and everything inside it. false: not compared; it still shows, marked as not compared, and never counts as a difference (a timestamp, a request id). On the comparison itself ("$" for files opened together), it applies to every value; on a field name ("updatedAt") or a path, to that field and what it holds, its options over the comparison\'s. A path starts at the comparison, with * for the compared side and [] for every item: "$.*.meta" in files opened together, "$.*[].price" in a diff of two lists.',
		oneOf: [
			{ const: false },
			{
				type: 'object',
				additionalProperties: false,
				properties: {
					unordered: {
						type: 'boolean',
						description:
							'true: a list holds the same items in any order. Lists of objects are matched by their id field where they have one, else by their values.'
					},
					by: {
						type: 'string',
						description:
							'On a list of objects: the field its items are matched by, in any order (e.g. "sku"). On a diff of two lists: the column its items are matched by. Applies to this list only, not to lists inside it.'
					},
					tolerance: {
						oneOf: [
							{ type: 'number', minimum: 0 },
							{ type: 'string', pattern: '^\\d+([.,]\\d+)?\\s?%$' }
						],
						description:
							'Numbers at most this far apart are the same: 0.01 lets 9.999 and 10 pass. A share of the larger as text: "1%" lets 990 and 1000 pass.'
					},
					ignoreCase: {
						type: 'boolean',
						description:
							'true: text that differs only in letter case is the same ("Shipped", "SHIPPED").'
					},
					trim: {
						type: 'boolean',
						description:
							'true: text that differs only in spaces, tabs or line breaks at its ends is the same.'
					}
				}
			}
		]
	}
} satisfies Record<keyof FieldOptions, object>;

/**
 * Builds the JSON Schema for the options editor, so it can check options and offer them as you type.
 * It names what the plugins installed when it is made offer: make it after installing them.
 */
export const auiSchema = () =>
	withMarkdown({
		type: 'object',
		description:
			'Keys are a field name ("amount", at any depth) or a path from the root ("$.orders[].amount", "orders.*.amount", "orders[2].amount" for the third item only, "$.labels[\'app.kubernetes.io/name\']" for a key with dots). "$" alone is the root. Where an option goes: options marked "on the table" go on the list\'s own key ("$" when the document is the list, "orders" or "$.orders" for { "orders": [...] }); options marked "on a column" go on the field name ("amount") or a path through every item ("$.orders[].amount"); a path with an index is ignored inside a table. When several keys match, they merge: field names first, then paths, the most specific last.',
		additionalProperties: {
			type: 'object',
			description:
				'How to show what the key matches: a value, a field, a table or its columns.',
			additionalProperties: false,
			properties: OPTION_PROPERTIES
		}
	});
