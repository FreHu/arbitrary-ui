// Defines the JSON Schema of aui files, which the web app's editor and VS Code validate and complete against.
import { stringify } from './json';
import type { ClockReading } from './values/durations';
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
import { MAX_DECIMALS } from './values/number-format';
import type { Aggregate } from './table';
import type { DateFormat } from './values';
import { pluginViews, valueKinds } from '../plugins';

/** Pairs one value of an option with fixed values with what it does, in markdown. */
type Choice = readonly [value: string | boolean, text: string];

const plainText = (markdown: string) => markdown.replaceAll('`', '');

/** Ends a text with a period, unless it is empty or already ends a sentence. */
const sentence = (text: string) =>
	!text.trim() || /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;

/**
 * Describes an option with fixed values, each explained: the editor shows a suggested value's own line
 * beside it, and a written one's on hover. `description` lists them all, each value's text a sentence of
 * its own after the value, for tools that read only that.
 */
function choices(intro: string, values: readonly Choice[]) {
	const shown = (v: Choice[0]) => stringify(v);
	return {
		enum: values.map(([v]) => v),
		description: [
			sentence(plainText(intro)),
			...values.map(([v, t]) => `${shown(v)}: ${sentence(plainText(t))}`)
		].join(' '),
		markdownDescription: [
			sentence(intro),
			'',
			...values.map(([v, t]) => `- \`${shown(v)}\`: ${sentence(t)}`)
		].join('\n'),
		enumDescriptions: values.map(([, t]) => sentence(plainText(t))),
		markdownEnumDescriptions: values.map(([, t]) => sentence(t))
	};
}

/** Matches quoted names and JSON in a description, to set them as code: `"amount"`, `{ "by": "amount" }`. */
const QUOTED = /[{[][^{}[\]]*"[^{}[\]]*[}\]]|"[^"\n]*"/g;
const codeSpans = (text: string) => text.replace(QUOTED, (m) => `\`${m}\``);

/**
 * Describes an option whose text holds a list: in `description` each item is a sentence after the
 * intro, in markdown a bullet, with what follows the list after it.
 */
function listed(intro: string, items: readonly string[], outro = '') {
	return {
		description: [intro, ...items, outro].filter(Boolean).join(' '),
		markdownDescription: [
			codeSpans(intro),
			'',
			...items.map((i) => `- ${codeSpans(i)}`),
			...(outro ? ['', codeSpans(outro)] : [])
		].join('\n')
	};
}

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
		`A heading of level ${s[1]}`
	]),
	['bold', 'Bold'],
	['italic', 'Italic'],
	['underline', 'Underlined']
];
const textStyles = () => choices('A text style.', TEXT_STYLE_CHOICES);

/**
 * Describes a text an aui file words for readers: one for every language, or one per culture, the
 * reader's region first, then their language, then English.
 */
const wording = (description: string) => ({
	description,
	anyOf: [
		{ type: 'string', description: 'One text for every language.' },
		{
			type: 'object',
			description:
				'The text per language, for example { "en": "Amount", "cs": "Částka" }. Each reader gets the text for their region ("cs-CZ") if there is one. Otherwise they get the text for their language ("cs"), else the English one.',
			propertyNames: { pattern: '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$' },
			additionalProperties: { type: 'string' }
		}
	]
});

/** Describes each option of FieldOptions for the schema: a missing or extra one is a type error. */
const OPTION_PROPERTIES = {
	label: wording(
		'Shows this name for the field or column instead of its key. Without it, the key shows in readable form, so "orderNumber" reads "Order Number".'
	),
	heading: {
		type: 'string',
		description:
			'Sets the document\'s heading, shown large above everything. Only on "$", the whole document. An exported page uses it as its title. In the app, it also names the exported file. On the command line, --title overrides it. It is not the same as the "title" option.'
	},
	select: {
		type: 'string',
		description:
			'Shows only what a JSONPath query (RFC 9535) finds, for example "$.data.products" or "$..orders[?@.total > 100]". Only on "$", the whole document. A single match shows as that value and keeps its place in the document. Other options then name it by its paths in the document, such as "$.data.products[].price". Several matches show as a list, which is a document of its own. Other options then name its parts from "$", such as "$[*].price". Options on field names apply in both cases. If the query finds nothing, or isn\'t valid JSONPath, a message says so in place of the document. An exported page carries the whole document and runs the query again when opened. On the command line, the exported page carries only the selection, whether --select or this option asks for it.'
	},
	title: {
		type: 'string',
		description:
			'Picks the field that names each of these objects where it shows in one line, for example "method" for payments. Set on a field, it names the field\'s section while collapsed. Set on a column, it names the object in each cell. Set on the table, it names the items in a scatter plot or graph. Without it, a name-like field is used (name, displayName…), else a code (orderNumber, sku), else an ID, else a category.'
	},
	hidden: {
		type: 'boolean',
		description:
			'Hides this field when true. An exported page still carries its value; to keep the value out of the data, use "mask". On a table column, it only starts the column hidden. The column stays in the column list, so you can show it again. In a table of 50 items or more, a column that fewer than 1 in 20 items fill starts hidden. Set false to show it.'
	},
	pinned: choices(
		'Keeps a column at one edge while the table scrolls sideways. Set it on a column. Without it, a column scrolls with the rest. The exception is a comparison\'s key column, which starts pinned at the start. A `"detail"` column is never pinned.',
		[
			['start', 'Pins it at the edge the table starts from, the left'],
			['end', 'Pins it at the edge the table ends at, the right']
		]
	),
	detail: {
		type: 'boolean',
		description:
			'Shows a column in full on a line of its own under each row, across the table, instead of as a column. Set it on a column. It suits long text, such as a description or a message. Search, sorting and filters still use it.'
	},
	cards: {
		type: 'boolean',
		description:
			'Shows each item as a card of its fields instead of a row. Set it on the table. It does what Show as cards in the column chooser does. A column with its own "detail": false stays a column.'
	},
	cardsPerRow: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_CARDS_PER_ROW,
		description:
			'Sets the most cards that show side by side. Set it on the table, with cards on. A narrow pane fits fewer. Without it, one card shows per row.'
	},
	get format() {
		return choices(
			"Forces how a value is formatted, instead of what its key and value suggest. It is ignored for an empty value and for a value that can't be shown that way.",
			[
				[
					'text',
					'Shows the value as written and wrapped, with nothing detected. JSON in a string stays a string.'
				],
				[
					'plain',
					'Shows the value as written, in the code font on one line. It suits an ID or a code.'
				],
				['number', 'Shows a number with its digits grouped'],
				[
					'money',
					'Shows money in the currency the `"currency"` option names. Without it, the item\'s currency field decides, else a currency code the key ends in, such as `priceUsd`.'
				],
				['percent', 'Shows a percentage. Both `0.15` and `15` show as 15%.'],
				['bytes', 'Shows a number of bytes as KB, MB and so on'],
				[
					'duration',
					'Shows a duration. A number counts in the unit `"sourceUnit"` names, else in milliseconds. An ISO 8601 duration string such as `PT3M` works too.'
				],
				[
					'date',
					'Shows a date, as `"dateFormat"` says. The value is a date string, or a number of Unix seconds or milliseconds.'
				],
				[
					'chip',
					'Shows the value as a colored label. `"tones"` sets its color.'
				],
				[
					'boolean',
					'Shows a yes/no mark. `true`, `1`, `yes`, `y` and `on` read as yes, `false`, `0`, `no`, `n` and `off` as no, in any case. Anything else shows as it would without the format.'
				],
				['link', 'Shows an http(s) link'],
				[
					'image',
					'Shows an image from base64, a data URI or an http(s) URL. A URL shows as a link until the reader turns on web media.'
				],
				[
					'email',
					'Shows a mailto link for an address. Anything else shows as it would without the format.'
				],
				[
					'color',
					'Shows a CSS color with its swatch: a hex code, a color function such as `rgb()`, or a color name. Anything else shows as it would without the format.'
				],
				['json', 'Shows a string holding JSON as the structure it holds'],
				['markdown', 'Renders a string as markdown'],
				[
					'code',
					'Shows the value in the code font. CSS, HTML, XML, SQL and other known languages show as a laid-out block.'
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
			'Makes each value this key matches a link, for example "https://store.steampowered.com/app/{value}". {value} is replaced by the value as written, not as shown: 1234, not 1,234. A number counts by its value, so 1.50 goes in as 1.5. The app encodes it for the link, so a space becomes %20. In a web address, a slash in the value is encoded too. A path without a scheme, such as "{value}" or "docs/{value}.md", links to a file beside the data, which the app opens. There, slashes in the value stay folders. The value still shows as it would without the link. Null, an empty string and structures get no link, and neither does a value shown as a chip or an image. Only an http(s) URL or a path counts. A path that climbs out with .. gets no link. A template without {value} is ignored. Nothing is fetched until you click the link.'
	},
	language: {
		type: 'string',
		description:
			'Names the code\'s language by its file extension, for example "ts" or "css". Use it with "format": "code". The language is taken as given instead of guessed from the text. CSS, HTML, XML and SQL are colored. Other languages are laid out as written.'
	},
	linkUnless: {
		type: 'string',
		description:
			'Names the column that turns off the link for an item. Use it with "linkTemplate". Where that column\'s value is true, the item gets no link, for example for a file the app can\'t open.'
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
			'Styles a simple value as markdown would. The styles are h1–h6 for a heading, bold, italic and underline. A list combines them, with one heading level at most, for example ["h2", "bold"]. In an object, a heading takes the field\'s whole row, without the field\'s name. In a table cell, it only looks like a heading. Chips keep their own size.'
	},
	ellipsis: choices(
		'Sets where a table cell too narrow for its value puts the "…". Without it, paths and IDs get `"middle"`, and other text wraps.',
		[
			[
				'middle',
				'Keeps the end visible, as a file name or an ID needs (`3f2a8c4e-…41ab07`)'
			],
			['end', 'Keeps the start visible'],
			['none', 'Wraps the whole value']
		] satisfies [Ellipsis, string][]
	),
	currency: {
		type: 'string',
		description:
			'Shows a number as money in this currency, given as an ISO 4217 code such as "EUR". It wins over a currency field in the item: currency, currencyCode, currency_code, curr or ccy. Leave it out when the items name their own currency.'
	},
	sourceUnit: choices(
		'Says what a number counts, which the data rarely says. Without it, some numbers show as written, with their column heading marked. These are a number under a key that only says `duration`, a percentage of 1 or less, and a bare bitrate.',
		[
			['ms', 'A duration in milliseconds'],
			['s', 'A duration in seconds. `90` reads 1:30.'],
			['min', 'A duration in minutes'],
			['h', 'A duration in hours'],
			['fraction', 'A percentage as a fraction. `0.15` reads 15%.'],
			['percent', 'A percentage as written. `15` reads 15%.'],
			['bps', "A bitrate in bits per second, as ffprobe's `bit_rate` gives it"],
			[
				'kbps',
				"A bitrate in kilobits per second, as Subsonic's `bitRate` gives it. `320` reads 320 kb/s."
			],
			['Mbps', 'A bitrate in megabits per second'],
			[
				'bp',
				'Basis points. `30` reads 30 bp, with 0.30% on hover. Without this unit, a bare `bp` key may mean base pairs, so it shows bp without the percent.'
			]
		] satisfies [SourceUnit, string][]
	),
	decimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			"Sets how many digits show after the decimal point, in numbers, money and percentages. It doesn't apply to bytes or durations."
	},
	sourceDecimals: {
		type: 'integer',
		minimum: 0,
		maximum: MAX_DECIMALS,
		description:
			'States how many digits after the decimal point the numbers are written with, such as 2 for 1004.40. The numbers keep those digits, and so do their totals and chart labels. A column of a CSV file or markdown table states it by itself when all its numbers have the same digits after the point. Money and prices keep at least the digits they would show anyway, so a price of 12.5 still reads 12.50. Percentages, bytes and durations follow their own rules. "decimals" wins over it.'
	},
	multiplier: {
		type: 'number',
		description:
			'Multiplies every number by this before showing it. It suits a column written in thousands or in 万元 (tens of thousands of yuan). With 10000, 1,234 reads 12,340,000. The tooltip shows the value as written. Totals scale with it.'
	},
	get view() {
		return choices(
			"Forces how a structure is laid out. A structure that can't be laid out that way shows as detected.",
			[
				['auto', 'Lays it out as detected'],
				['table', 'Shows one row per item or key'],
				[
					'pivot',
					'Shows `{ a: {…}, b: {…} }` as one row per inner key, with a column each for `a` and `b`. Differences are highlighted.'
				],
				['list', "Shows a list's items one under another"],
				['object', 'Shows fields and their values'],
				['chips', 'Shows a list of simple values as chips'],
				[
					'tiles',
					'Shows a list of objects as tiles in a grid, as a file manager shows icons. Each tile is named by its `"title"` field. It shows an image the item holds, or the icon its `"icons"` option gives.'
				],
				[
					'json',
					"Writes the structure out as colored JSON, with Copy, whatever the file's format"
				],
				[
					'code',
					'Shows the text as written, colored, with comments and spacing kept, and with Copy. A markdown table shows with its pipes. A masked or selected document shows JSON instead.'
				],
				[
					'graph',
					'Draws a table\'s items as links between its `"from"` and `"to"` columns, above the table'
				],
				[
					'diff',
					'Shows one table of what was added, removed and changed between two lists of items. It works on an object of exactly two lists, such as `{ "before": […], "after": […] }`. Items are matched by a key column. On an object of exactly two texts, it shows them side by side, line by line, with the changed words marked.'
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
		...listed(
			'Lists the table\'s columns, in the order they show. Set it on the table. "..." stands for the columns you don\'t name, in their own order: ["id", "..."] puts id first and keeps the rest. "…" counts as "..." too. Without "...", the columns you leave out are gone, also from the column chooser. To start a column hidden, set "hidden" on it. A column can also be worked out from others:',
			[
				'"customer.name": a nested field.',
				'"items[].sku": every item\'s field, joined in one cell.',
				'"items[].price:sum" or "items[]:count": the items\' total or how many there are.',
				'"events[].at:span": the time from the first item\'s date to the last.',
				'"placedAt→deliveredAt": the time from one date to the other.',
				'"time:since": the time since the item before, in time order.'
			],
			'A worked-out column you list after "..." shows beside the column it comes from. A currency conversion ("convert") makes its own, such as "amount_EUR", which you can list too.'
		)
	},
	compute: {
		type: 'object',
		propertyNames: { minLength: 1 },
		additionalProperties: { type: 'string', minLength: 1 },
		...listed(
			'Adds a column per formula, named by its key. Set it on the table. A formula names a field as it is, or in backticks when the name has spaces (`Unit price`), and can read the columns computed before it. For example:',
			[
				'"total": "price * qty"',
				'"name": "first + \' \' + last"',
				'"lines total": "sum(lines[].(price * qty))": a value per item of a list, added up.',
				'"refunds": "count(lines[refund])": the items a condition keeps.',
				'"late": "deliveredAt - placedAt > 3d": the time between two dates, against 3 days.',
				'"with VAT": "round(price * 1.21, 2)"'
			],
			'"columns" places the new columns like any other. A formula that has a mistake adds no column; an item it fails for gets an empty cell.'
		)
	},
	unnest: {
		type: 'array',
		items: { type: 'string', minLength: 1 },
		minItems: 1,
		description:
			'Makes one item per object in the table\'s nested lists, named in turn. Set it on the table. For example, ["departments", "projects"] makes one item per project. Each item starts with the parents it sits under.'
	},
	width: {
		type: 'integer',
		minimum: 1,
		maximum: MAX_WIDTH,
		description:
			"Sets a column's width in pixels, as dragging its edge does. Set it on a column."
	},
	description: {
		type: 'string',
		description:
			"Explains what the field means. It shows on hover over the field's name or its column's heading."
	},
	expected: {
		type: 'object',
		additionalProperties: {
			type: 'object',
			additionalProperties: {
				type: 'object',
				properties: {
					from: {
						description: 'The value before the change, as written.'
					},
					to: { description: 'The value after the change.' },
					note: { type: 'string', description: 'Why the change is expected.' }
				},
				required: ['from', 'to'],
				additionalProperties: false,
				description: 'The expected change to this field.'
			},
			description: 'The expected changes to one item, by field.'
		},
		description:
			'Lists the changes a reviewer expects, by each item\'s key, then by field. Set it on a comparison. For example: { "E17": { "salary": { "from": 3000, "to": 3300, "note": "Raise, HR ticket 412." } } }. A change that matches an expected one exactly shows as expected and doesn\'t count. Any other change to that value still counts. You can add them from a changed value\'s menu in the preview.'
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
			'Adds notes to a list\'s items. Set it on a list. Each note goes under the item\'s key: the value of the field whose values are all different, such as an ID. A note is one text for the item, or a text per field. For example: { "E09": "Left on 31 October.", "E17": { "salary": "Raise from October." } }. You can add them from a value\'s menu in the preview.'
	},
	pageSize: {
		type: 'integer',
		minimum: PAGE_SIZES.min,
		maximum: PAGE_SIZES.max,
		description:
			"Sets how many items a page holds. Set it on the table or tiles. Without it, the reader's Items per page setting decides, else 25, or 100 for tiles."
	},
	pager: choices(
		"Sets where the page buttons sit, whatever the reader's display settings say. Set it on the table or tiles. Without it, the display settings decide.",
		[
			['top', 'Above the table'],
			[
				'bottom',
				'Below the table. The item count shows even when there is only one page.'
			],
			['both', 'Above and below the table'],
			[
				'none',
				'No pages. Every item is in one table, and only those on screen are drawn, as a file list scrolls. This works for tables only. Tiles still page.'
			]
		]
	),
	valueDistribution: {
		type: 'boolean',
		description:
			"Leaves out, when false, the value distribution under each heading, how the column's values divide up. Set it on the table. Without it, a table of 20 items or more shows it, up to the reader's Items read to judge columns (5,000 unless changed); true shows it on a bigger table too."
	},
	collapsed: {
		type: 'boolean',
		description:
			"Starts a section closed when true, or open when false. Set it on a field that holds a list or object. Without it, the document's top two levels start open and deeper ones closed."
	},
	dateFormat: choices(
		"Sets how dates show. Without it, the reader's settings decide.",
		[
			['auto', 'The date, and its time when the value has one'],
			['date', 'The date only'],
			['datetime', 'The date and the time'],
			['time', 'The time only'],
			['month', 'The month and year only, such as `Jan 2026`'],
			['relative', '"3 days ago", with the exact date on hover'],
			['iso', 'As ISO 8601, such as `2024-03-05T14:30:00Z`']
		] satisfies [DateFormat, string][]
	),
	sourceClock: choices(
		'Says what a two-part clock under a duration counts. Without it, such a clock shows as written. The exception is a column where a clock with hours, such as `1:00:00` beside `45:00`, shows that the column is `m:ss`.',
		[
			[
				'h:mm',
				"Hours and minutes, such as a flight's `2:15` or a timesheet's `7:30`"
			],
			['m:ss', "Minutes and seconds, such as a track's `3:45`"]
		] satisfies [ClockReading, string][]
	),
	sourceZone: {
		type: 'string',
		description:
			'Names the IANA time zone that date-times without an offset were written in. For example, "UTC" for Python\'s utcnow(), or "Europe/Prague" for a local MySQL DATETIME. With it, such a time shows in the reader\'s time zone and can read "3 hours ago". Without it, the time shows as written, because its moment is unknown.'
	},
	aggregate: choices('Shows a total in the footer row. Set it on a column.', [
		['count', 'How many items hold a value'],
		['distinct', 'How many different values there are'],
		['sum', 'The sum'],
		['avg', 'The average'],
		[
			'min',
			'The lowest value: the smallest number or the earliest date. Text has none.'
		],
		[
			'max',
			'The highest value: the largest number or the latest date. Text has none.'
		],
		[
			'median',
			'The middle value, with half the items below it. Works for dates too.'
		],
		[
			'stdev',
			'The sample standard deviation (n − 1), as Excel’s STDEV.S computes it. It says how far values lie from the average, in the column’s unit.'
		],
		['range', 'The highest value minus the lowest'],
		[
			'p90',
			'The value that 90 % of the items lie at or below, as Excel’s PERCENTILE.INC computes it. Needs 10 values.'
		],
		[
			'p95',
			'The value that 95 % of the items lie at or below. Needs 20 values.'
		],
		[
			'p99',
			'The value that 99 % of the items lie at or below. Needs 100 values.'
		]
	] satisfies [Aggregate, string][]),
	mask: choices(
		'Hides the value itself, in the data and not only on screen. Search, copies, charts and exported pages get only the mask. A list or object is redacted whole.',
		[
			['redact', 'Shows a fixed-length `••••••••`, however long the value was'],
			[
				'ends',
				'Keeps the last letters and digits, a quarter of them and at most 4. Separators stay, as in `•••• •••• •••• 4242`.'
			],
			[
				'prefix',
				"Keeps a secret's kind and first few characters, as in `sk_live_51Hx…`"
			],
			[
				'email',
				"Keeps the first letter and the domain, as in `j•••@example.com`. A value that isn't an email is redacted."
			]
		] satisfies [Mask, string][]
	),
	scale: choices(
		'Colors each cell of a number column by its value. Set it on a number column.',
		[
			['shade', 'Light to dark, from low to high'],
			['bar', 'A bar behind the value, starting from zero'],
			['diverge', 'Red below zero, blue above']
		] satisfies [ColorScale, string][]
	),
	range: {
		type: 'array',
		items: { type: 'number' },
		minItems: 2,
		maxItems: 2,
		description:
			"Sets the values a column's color scale runs between, low to high, such as [1, 5] for a rating. Set it on a number column. Without it, the scale runs from the column's lowest value to its highest."
	},
	convert: {
		type: 'object',
		description:
			'Adds a column in one currency beside a money column whose items use different currencies. Set it on that money column. The new column is keyed "<column>_<to>", for example "amount_EUR", and it totals, sorts and charts. The original column stays, and its "aggregate" moves to the new column. It needs "rate" or "rates". Items already in the "to" currency need no rate. Items that can\'t be converted are left out of totals.',
		additionalProperties: false,
		properties: {
			to: {
				type: 'string',
				description: 'The ISO 4217 currency to convert to, for example "EUR".'
			},
			rate: {
				type: 'string',
				description:
					'Names the field on each item that holds its exchange rate. The amount is multiplied by it.'
			},
			divide: {
				type: 'boolean',
				description:
					'Divides by the rate instead of multiplying, for a rate given as units per "to" currency. Use it with "rate".'
			},
			rates: {
				type: 'object',
				additionalProperties: { type: 'number' },
				description:
					'Gives a fixed table of rates, keyed by the currency the item\'s currency field names: currency, currencyCode, currency_code, curr or ccy. Each rate says how many units of "to" one unit of that currency is, for example { "CZK": 0.04 }.'
			}
		}
	},
	tileSize: choices(
		'Sets how big the tiles are. Set it on a list with `"view": "tiles"`. Without it, they are medium.',
		[
			['small', 'Small, with many to a row and small icons'],
			['medium', 'Medium'],
			['large', 'Large, with images big enough to tell apart']
		] satisfies [TileSize, string][]
	),
	badge: {
		type: 'string',
		description:
			'Names the field that marks an item\'s tile with a small icon, where the item has a value in it. Set it on a list with "view": "tiles". That field\'s "icons" option picks the icon, and its "values" option the name shown on hover. For example, set "state" here and "icons": { "gone": "alert" } on the state field.'
	},
	icons: {
		type: 'object',
		additionalProperties: choices(
			'The icon of the tiles with this value.',
			TILE_ICONS.map((i) => [i, i] as [TileIcon, string])
		),
		description:
			'Sets the icon an item\'s tile shows for each value of this column, for example { "folder": "folder", "json": "file-json" }. Set it on a column, with "view": "tiles" on the list. A tile whose item holds an image shows the image instead.'
	},
	tones: {
		type: 'object',
		additionalProperties: choices('The color of the chips with this value.', [
			['good', 'Good news, such as paid or done'],
			['bad', 'Bad news, such as failed or cancelled'],
			['warn', 'Needs a look, such as on hold or overdue'],
			['neutral', 'Neither, such as a draft or unknown']
		] satisfies [NamedTone, string][]),
		description:
			'Sets a color per value, for values shown as a chip or a yes/no mark, for example { "on hold": "warn" }. It does nothing on other values, so add "format": "chip" where they aren\'t chips already. The keys are values as written, not as shown; a number counts by its value, so 1.50 is "1.5".'
	},
	scatter: {
		type: 'object',
		additionalProperties: false,
		required: ['x', 'y'],
		properties: {
			x: { type: 'string', description: 'The number column across.' },
			y: { type: 'string', description: 'The number column up.' },
			color: {
				type: 'string',
				description: 'The column the dots are colored by.'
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
					'Splits the plot into four quarters, with each dot named by its "title". Set true, or name the quarters in this order: top right, top left, bottom left, bottom right. For example, ["Build now", "Toys", "Drop", "Chores"].'
			},
			split: {
				type: 'object',
				additionalProperties: false,
				properties: {
					x: {
						type: 'number',
						description: 'The value across where the plot splits.'
					},
					y: {
						type: 'number',
						description: 'The value up where the plot splits.'
					}
				},
				description:
					'Sets where each axis splits. Use it with "quadrants". Without it, an axis splits in the middle of the scale its values are on, such as 0–1, 1–5, 0–10 or 0–100. If none fits, it splits in the middle of their range.'
			}
		},
		description:
			'Plots the table\'s items as dots above it, one number column against another. Set it on the table. With "quadrants", it becomes a quadrant chart.'
	},
	values: {
		type: 'object',
		additionalProperties: wording('The text the value shows as.'),
		description:
			'Shows a value as other text, for example { "P": "Paid" }. The text can be given per language: { "P": { "en": "Paid", "cs": "Zaplaceno" } }. The value as written shows on hover. "tones" and CSS still match the value as written, not the text. A number counts by its value: 1.50 and 1.5 are the same, and the key is written "1.5".'
	},
	groupBy: {
		type: 'string',
		description:
			'Opens the table grouped by this column, one group per value. Set it on the table. "chart", "measure" and "split" need it.'
	},
	tree: {
		type: 'string',
		description:
			'Nests the table\'s items as a tree, by the /-separated paths in this column, such as "docs/setup.md". Set it on the table. Each folder is a line that opens and closes. Each item is named by the last segment of its path. A path ending in a slash, such as "drafts/", is a folder of its own, shown even with nothing in it. A button switches between the tree and the flat table.'
	},
	period: choices(
		'Sets the period each group spans, when `"groupBy"` names a date column. Periods follow the time zone the dates are shown in. The chart above draws one bar or point per period, in time order. Without it, the period is the one that gives a handful to a few dozen groups over the span of the dates. That is a day up to 45 days, a week up to 26 weeks, a month up to 4 years, a quarter up to 12 years, and a year beyond. It is ignored unless the grouped column holds dates.',
		[
			['day', 'A calendar day'],
			['week', 'An ISO week, starting on Monday'],
			['month', 'A calendar month'],
			['quarter', 'A quarter of the year'],
			['year', 'A calendar year'],
			[
				'exact',
				'Makes each distinct value its own group, as for a column of text. The chart\'s bars are sorted by size, and `"line"` draws as bars.'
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
						description: 'The column to sort by.'
					},
					dir: choices('Sets the direction, ascending unless `"desc"`.', [
						['asc', 'Ascending, from A to Z, low to high, oldest first'],
						['desc', 'Descending, from Z to A, high to low, newest first']
					])
				}
			}
		],
		description:
			'Opens the table sorted by this column. Set it on the table. Give the column\'s name, such as "amount", to sort ascending. To set the direction, give an object such as { "by": "amount", "dir": "desc" }.'
	},
	filter: {
		anyOf: [
			{
				type: 'array',
				items: { type: ['string', 'number', 'boolean', 'null'] },
				description: 'The values to keep. null keeps empty cells.'
			},
			{ const: 'duplicates', description: 'Items whose value repeats.' },
			{
				const: 'empty',
				description: 'Empty cells, whether the field is missing, null or "".'
			},
			{ const: 'notEmpty', description: 'Cells that hold a value.' },
			{
				type: 'object',
				additionalProperties: false,
				minProperties: 1,
				properties: {
					min: {
						type: 'number',
						description: 'Keeps numbers from this one up.'
					},
					max: { type: 'number', description: 'Keeps numbers up to this one.' },
					from: {
						type: 'string',
						pattern: DAY.source,
						description: 'Keeps days from this one on, as yyyy-mm-dd.'
					},
					to: {
						type: 'string',
						pattern: DAY.source,
						description: 'Keeps days up to this one, as yyyy-mm-dd.'
					},
					except: {
						type: 'array',
						items: { type: ['string', 'number', 'boolean', 'null'] },
						description: 'Leaves out these values, numbers or days.'
					},
					contains: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keeps values containing any of these, ignoring case.'
					},
					equals: {
						type: 'array',
						items: { type: 'string' },
						minItems: 1,
						description: 'Keeps values equal to any of these, ignoring case.'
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
						description: 'Keeps empty cells of these kinds.'
					}
				}
			}
		],
		...listed(
			'Opens the table filtered to what this says. Set it on a column. The reader can change or clear the filter. It takes one of these forms.',
			[
				'Values to keep, such as ["paid", "shipped"].',
				'{ "min", "max" } for a range of numbers.',
				'{ "from", "to" } for a range of days.',
				'{ "except": [...] } for values to leave out.',
				'{ "contains": [...] } or { "equals": [...] } for text to match.',
				'"duplicates" for items whose value repeats.',
				'"empty" for empty cells of any kind, or "notEmpty" for cells that hold a value.',
				'{ "empty": [...] } for the kinds of empty cell to keep: "missing" (no such field), "null" and "emptyString" ("").'
			],
			'"contains" and "equals" stand alone. "except" stands alone or with a number or day range.'
		)
	},
	chart: choices(
		'Sets the chart shown above the groups. Set it on the table, with `"groupBy"`.',
		[
			['bar', 'Horizontal bars, one for each group'],
			[
				'column',
				'Vertical bars: the usual way to draw groups that are periods of time'
			],
			['line', 'A line when grouped by date, otherwise horizontal bars'],
			['pie', "Each group's share of the whole"],
			[
				'treemap',
				"Each group's share of the whole, as a rectangle sized by it. It shows every group, however many, the biggest first."
			],
			[
				'boxPlot',
				'A box plot of each group\'s values in the `"measure"` column'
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
							'Takes only the amounts in this currency, for example "EUR".'
					}
				}
			}
		],
		description:
			'Names the number column whose sum per group the chart shows, whether or not the table totals it. Set it on the table, with "groupBy". Without it, the chart counts items. For "boxPlot", it names the number column whose values the box plots show. For a column of amounts in several currencies, you can take one currency\'s amounts alone: { "column": "amount", "currency": "EUR" }.'
	},
	split: {
		type: 'string',
		description:
			'Stacks each bar, or splits the line, by the values of this column. Set it on the table, with "groupBy" and a bars or line chart. Pick a column with 2 to 12 different values.'
	},
	from: {
		type: 'string',
		description:
			'Names the column that holds one end of each item\'s link, for example "origin". Set it on the table, with "view": "graph" and "to".'
	},
	to: {
		type: 'string',
		description:
			'Names the column that holds the other end of each item\'s link, for example "destination". Set it on the table, with "view": "graph" and "from".'
	},
	compare: {
		description:
			'Sets how a comparison treats what this key matches, and everything inside it. Comparisons are files opened together, and the "pivot" and "diff" views. Set false to leave it out of the comparison: it still shows, marked as not compared, and never counts as a difference. That suits a timestamp or a request ID. On the comparison itself, the setting applies to every value; for files opened together, that key is "$". On a field name such as "updatedAt", or on a path, it applies to that field and what it holds. There it wins over the comparison\'s own setting. A path starts at the comparison, with * for each compared side and [] for every item. For example, "$.*.meta" in files opened together, or "$.*[].price" in a diff of two lists.',
		oneOf: [
			{ const: false },
			{
				type: 'object',
				additionalProperties: false,
				properties: {
					unordered: {
						type: 'boolean',
						description:
							'Treats a list as holding the same items in any order when true. Lists of objects are matched by their id field where they have one, else by their values.'
					},
					by: {
						type: 'string',
						description:
							'Names the field that matches a list\'s objects, in any order, for example "sku". On a diff of two lists, it names the column that matches items. It applies to this list only, not to lists inside it.'
					},
					tolerance: {
						oneOf: [
							{ type: 'number', minimum: 0 },
							{ type: 'string', pattern: '^\\d+([.,]\\d+)?\\s?%$' }
						],
						description:
							'Treats numbers at most this far apart as the same. For example, 0.01 lets 9.999 and 10 pass. As text, it is a share of the larger number: "1%" lets 990 and 1000 pass.'
					},
					ignoreCase: {
						type: 'boolean',
						description:
							'Treats text that differs only in letter case as the same when true, such as "Shipped" and "SHIPPED".'
					},
					trim: {
						type: 'boolean',
						description:
							'Treats text that differs only in spaces, tabs or line breaks at its ends as the same when true.'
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
		...listed(
			'Sets options per key. Each key names what its options apply to.',
			[
				'A field name, such as "amount", matches that field at any depth.',
				'A path from the root matches the places it names. For example: "$.orders[].amount", "orders.*.amount", "orders[2].amount" for the third item only, or "$.labels[\'app.kubernetes.io/name\']" for a key with dots.',
				'"$" alone is the root, the whole document.'
			],
			'Options you set on the table go on the list\'s own key. That is "$" when the document is the list, or "orders" or "$.orders" for { "orders": [...] }. Options you set on a column go on the field name, such as "amount", or on a path through every item, such as "$.orders[].amount". A path with an index is ignored inside a table. When several keys match, their options merge. Field names come first, then paths, with the most specific last.'
		),
		additionalProperties: {
			type: 'object',
			description:
				'Sets how to show what the key matches, such as a value, a field, a table or its columns.',
			additionalProperties: false,
			properties: OPTION_PROPERTIES
		}
	});
