// Defines the JSON Schema of aui files, which the web app's editor and VS Code validate and complete against:
// each option's rules from its definition (aui-options.ts), with the words below.
import {
	MEASURE_UNITS,
	measureKind,
	measureName,
	type MeasureUnit
} from './values/measures';
import { stringify } from './json';
import { isPlainObject } from './guards';
import {
	OPTIONS,
	TEXT_STYLES,
	type BuiltInFormat,
	type BuiltInView,
	type OptionName
} from './aui-options';
import type { ChoiceOption, JsonSchema } from './aui-option';
import {
	FILE_SETTING_NAMES,
	FILE_SETTINGS,
	ROOT_KEY,
	settingIn,
	type FileSettingName
} from './file-settings';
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
 * it has none of its own.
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

/** Explains fixed values: an intro, then what each value does, by value. */
interface ChoiceTexts<V extends string> {
	intro: string;
	each: Record<V, string>;
}

/**
 * Holds an option's words: its description, and those of the parts of its rules, laid out as the rules are
 * (`properties`, `anyOf` by place, `items`), fixed values as {@link ChoiceTexts}.
 */
type Texts = { [key: string]: unknown };

/** Types an option's words: what each of its fixed values does, or descriptions laid out as its rules. */
type TextsOf<K extends OptionName> = K extends 'format'
	? ChoiceTexts<BuiltInFormat>
	: K extends 'view'
		? ChoiceTexts<BuiltInView>
		: (typeof OPTIONS)[K] extends ChoiceOption<infer V extends string>
			? ChoiceTexts<V>
			: Texts;

const isChoiceTexts = (t: unknown): t is ChoiceTexts<string> =>
	isPlainObject(t) && typeof t.intro === 'string' && isPlainObject(t.each);

/**
 * Lays an option's words over its rules, part by part. Fixed values take their texts in the rules' order;
 * one without a text throws, so a value added to an option can't go unexplained.
 */
function described(rules: unknown, texts: unknown, at: string): unknown {
	if (isChoiceTexts(texts)) {
		const values = (rules as { enum?: unknown[] }).enum;
		if (!Array.isArray(values))
			throw new Error(`${at}: words for fixed values, rules without`);
		const each = texts.each;
		return {
			...(rules as JsonSchema),
			...choices(
				texts.intro,
				values.map((v): Choice => {
					const text = Object.hasOwn(each, String(v))
						? each[String(v)]
						: undefined;
					if (text === undefined)
						throw new Error(`${at}: no words for ${stringify(v)}`);
					return [v as string, text];
				})
			)
		};
	}
	if (Array.isArray(rules) && Array.isArray(texts))
		return rules.map((r, i) => described(r, texts[i], `${at}/${i}`));
	if (isPlainObject(rules) && isPlainObject(texts)) {
		const out: Record<string, unknown> = { ...rules };
		for (const [k, t] of Object.entries(texts))
			out[k] = k in rules ? described(rules[k], t, `${at}/${k}`) : t;
		return out;
	}
	return texts === undefined ? rules : texts;
}

const TEXT_STYLE_TEXTS: ChoiceTexts<(typeof TEXT_STYLES)[number]> = {
	intro: 'A text style.',
	each: {
		h1: 'A heading of level 1',
		h2: 'A heading of level 2',
		h3: 'A heading of level 3',
		h4: 'A heading of level 4',
		h5: 'A heading of level 5',
		h6: 'A heading of level 6',
		bold: 'Bold',
		italic: 'Italic',
		underline: 'Underlined'
	}
};

/**
 * Describes a text an aui file words for readers: one for every language, or one per culture, the
 * reader's region first, then their language, then English.
 */
const wording = (description: string) => ({
	description,
	anyOf: [
		{ description: 'One text for every language.' },
		{
			description:
				'The text per language, for example { "en": "Amount", "cs": "Částka" }. Each reader gets the text for their region ("cs-CZ") if there is one. Otherwise they get the text for their language ("cs"), else the English one.'
		}
	]
});

/**
 * Explains each option to whoever writes an aui file: in the editor's hovers and completions, the option
 * reference and the schema written out. Plain data, laid out as each option's rules (see {@link Texts}).
 */
export const OPTION_TEXTS: { [K in OptionName]: TextsOf<K> } = {
	label: wording(
		'Shows this name for the field or column instead of its key. Without it, the key shows in readable form, so "orderNumber" reads "Order Number".'
	),
	labelHidden: {
		description:
			"Hides the field's name where it sits beside its value when true: in cards, in a row's detail and among an object's fields. The value then takes the name's room. Screen readers still hear the name, its \"label\" in the reader's language. A table column keeps its header, which holds sorting and the column menu."
	},
	heading: {
		description:
			'Sets the document\'s heading, shown large above everything. Only on "$", the whole document. An exported page uses it as its title. In the app, it also names the exported file. On the command line, --title overrides it. It is not the same as the "title" option.'
	},
	select: {
		description:
			'Shows only what a JSONPath query (RFC 9535) finds, for example "$.data.products" or "$..orders[?@.total > 100]". Only on "$", the whole document. A single match shows as that value and keeps its place in the document. Other options then name it by its paths in the document, such as "$.data.products[].price". Several matches show as a list, which is a document of its own. Other options then name its parts from "$", such as "$[*].price". Options on field names apply in both cases. If the query finds nothing, or isn\'t valid JSONPath, a message says so in place of the document. An exported page carries only what the query finds, masked, whether this option or --select on the command line asks for it.'
	},
	title: {
		description:
			'Picks the field that names each of these objects where it shows in one line, for example "method" for payments. Set on a field, it names the field\'s section while collapsed. Set on a column, it names the object in each cell. Set on the table, it names the items in a scatter plot or graph. Without it, a name-like field is used (name, displayName…), else a handle (username, email, slug), else a code (orderNumber, sku), else an ID, else a category. A guessed field whose text is longer than 40 characters is passed over. The field named here is taken at any length.'
	},
	hidden: {
		description:
			'Hides this field when true. An exported page still carries its value; to keep the value out of the data, use "mask". On a table column, it only starts the column hidden. The column stays in the column list, so you can show it again. In a table, a column that few or no items fill can start hidden. Set false to show it.'
	},
	pinned: {
		intro:
			'Keeps a column at one edge while the table scrolls sideways. Set it on a column. Without it, a column scrolls with the rest. The exception is a comparison\'s key column, which starts pinned at the start. A `"detail"` column is never pinned.',
		each: {
			start: 'Pins it at the edge the table starts from, the left',
			end: 'Pins it at the edge the table ends at, the right'
		}
	},
	detail: {
		description:
			'Shows a column in full on a line of its own under each row, across the table, instead of as a column. Set it on a column. It suits long text, such as a description or a message. `"closed"` shows the line closed under the column\'s heading, a click away, for text read only now and then, such as a stack trace. Search, sorting and filters still use it, and search opens a closed line it finds a match in.'
	},
	cards: {
		description:
			'Shows each item as a card of its fields instead of a row. Set it on the table. It does what Show as cards in the column chooser does. A column with its own "detail": false stays a column.'
	},
	cardsPerRow: {
		description:
			'Sets the most cards that show side by side. Set it on the table, with cards on. A narrow pane fits fewer. Without it, as many show side by side as the width fits.'
	},
	format: {
		intro:
			"Forces how a value is formatted, instead of what its key and value suggest. It is ignored for an empty value and for a value that can't be shown that way.",
		each: {
			text: 'Shows the value as written and wrapped, with nothing detected. JSON in a string stays a string.',
			plain:
				'Shows the value as written, in the code font on one line. It suits an ID or a code.',
			number: 'Shows a number with its digits grouped',
			money:
				'Shows money in the currency the `"currency"` option names. Without it, a currency code the key ends in decides, such as `priceUsd`, else a currency field beside it, else the item\'s currency field. A value that carries its own currency keeps it.',
			percent:
				'Shows a percentage. `15` reads 15%. A number of 1 or less, such as `0.15`, shows as written until `"sourceUnit"` says whether it is a fraction.',
			bytes: 'Shows a number of bytes as KB, MB and so on',
			duration:
				'Shows a duration. A number counts in the unit `"sourceUnit"` names, or its key, such as `waitMs`. Without either, it shows as written. Text that says its unit works too, such as `4 ms`, `1 h 30 min` or `PT3M`.',
			date: 'Shows a date, as `"dateFormat"` says. The value is a date string, or a number of Unix seconds or milliseconds.',
			chip: 'Shows the value as a colored label. `"tones"` sets its color.',
			boolean:
				'Shows a yes/no mark. `true`, `1`, `yes`, `y` and `on` read as yes, `false`, `0`, `no`, `n` and `off` as no, in any case. Anything else shows as it would without the format.',
			link: 'Shows an http(s) link',
			image:
				'Shows an image from base64, a data URI or an http(s) URL. A URL shows as a link until the reader turns on web media.',
			email:
				'Shows a mailto link for an address. Anything else shows as it would without the format.',
			color:
				'Shows a CSS color with its swatch: a hex code, a color function such as `rgb()`, or a color name. Anything else shows as it would without the format.',
			json: 'Shows a string holding JSON as the structure it holds',
			markdown: 'Renders a string as markdown',
			code: 'Shows the value in the code font. CSS, HTML, XML, SQL and other known languages show as a laid-out block.',
			version:
				'Shows a version as written: in a CSV file or a markdown table, `1.10` stays `1.10`, not `1.1`, and compares that way. A column whose header ends in version, ver, revision, rev, release or code reads so without it; any other column of numbers reads as numbers. On a path, it applies to every column of that name.',
			ip: 'Shows an IP address, IPv4 or IPv6, or a range such as `10.0.0.0/8`, as written. The column sorts and compares by address, IPv4 before IPv6, so `10.0.0.9` comes before `10.0.0.10`. Addresses are found without it, except under a name such as firmware or phone. Anything else shows as it would without the format.'
		}
	},
	link: {
		description:
			"Makes each value this key matches a link, to the address a formula gives, for example \"'https://store.steampowered.com/app/' + appId\". The formula reads the item's fields as written, as compute's formulas do, so \"'/src/' + file + '#L' + line\" links a file to its line. Text in quotes stays as written. Values from the data arrive in the link as written, whatever characters they hold: the app encodes them for where they land. An address is an http(s) URL, or a path to a file in the opened folder: from the data file's folder, or from the folder's root when it starts with /. #L12 names a line. A formula that gives nothing, such as \"binary ? null : path\", gives no link. The value still shows as it would without the link. Nothing is fetched until you click the link."
	},
	language: {
		description:
			'Names the code\'s language by its file extension, for example "ts" or "css". Use it with "format": "code". The language is taken as given instead of guessed from the text, and the code is colored as that language. "icu" needs no format: it colors the placeholders of ICU messages, such as "Hello {name}", in the text as it stands. A message with plural or select branches is colored without it.'
	},
	text: {
		anyOf: [TEXT_STYLE_TEXTS, { items: TEXT_STYLE_TEXTS }],
		description:
			'Styles a simple value as markdown would. The styles are h1–h6 for a heading, bold, italic and underline. A list combines them, each once, with one heading level at most, for example ["h2", "bold"]. In an object, a heading takes the field\'s whole row, without the field\'s name. In a table cell, it only looks like a heading. Chips keep their own size.'
	},
	ellipsis: {
		intro:
			'Sets where a table cell too narrow for its value puts the "…". Without it, paths and IDs get `"middle"`, and other text wraps.',
		each: {
			middle:
				'Keeps the end visible, as a file name or an ID needs (`3f2a8c4e-…41ab07`)',
			end: 'Keeps the start visible',
			none: 'Wraps the whole value'
		}
	},
	currency: {
		description:
			'Shows a number as money in this currency, given as an ISO 4217 code such as "EUR". It wins over a currency field in the item: currency, currencyCode, currency_code, curr or ccy. Leave it out when the items name their own currency.'
	},
	sourceUnit: {
		intro:
			'Says what a number counts, which the data rarely says. Without it, some numbers show as written, with their column heading marked. These are a number under a key that only says `duration`, a percentage of 1 or less, and a bare bitrate. A weight, a length or another measure shows its unit after the number, and totals and formulas convert it.',
		each: {
			us: "A duration in microseconds, as a trace's `ts` and `dur` count. Under a key that names a moment, a date when it is one.",
			ms: 'A duration in milliseconds',
			s: 'A duration in seconds. `90` reads 1.5 min.',
			min: 'A duration in minutes',
			h: 'A duration in hours',
			fraction: 'A percentage as a fraction. `0.15` reads 15%.',
			percent: 'A percentage as written. `15` reads 15%.',
			bps: "A bitrate in bits per second, as ffprobe's `bit_rate` gives it",
			kbps: "A bitrate in kilobits per second, as Subsonic's `bitRate` gives it. `320` reads 320 kb/s.",
			Mbps: 'A bitrate in megabits per second',
			bp: 'Basis points. `30` reads 30 bp, with 0.30% on hover. Without this unit, a bare `bp` key may mean base pairs, so it shows bp without the percent.',
			...(Object.fromEntries(
				MEASURE_UNITS.map((u) => [
					u,
					`${measureKind(u) === 'area' ? 'An' : 'A'} ${measureKind(u)} in ${measureName(u)}, whatever the name says`
				])
			) as Record<MeasureUnit, string>)
		}
	},
	decimals: {
		description:
			"Sets how many digits show after the decimal point, in numbers, money and percentages. It doesn't apply to bytes or durations."
	},
	sourceDecimals: {
		description:
			'States how many digits after the decimal point the numbers are written with, such as 2 for 1004.40. The numbers keep those digits, and so do their totals and chart labels. A column of a CSV file or markdown table states it by itself when all its numbers have the same digits after the point. Money and prices keep at least the digits they would show anyway, so a price of 12.5 still reads 12.50. Percentages, bytes and durations follow their own rules. "decimals" wins over it.'
	},
	separator: {
		description:
			'Reads each cell of a CSV or markdown table column as a list, split at this text. With `;`, `gift;priority` reads as the two items gift and priority. Spaces around an item are dropped, and so is an empty item. The items stay text. Nothing is split without it.'
	},
	header: {
		description:
			"Says whether a CSV file's first line names its columns. Set it on the document (`$`). With `false`, the first line is the first row and the columns are numbered (Column 1, Column 2). With `true`, it is the header. Without it, the first line is read as data when every column of numbers holds a number in it too, as a list of ranked websites (`1,google.com`) does."
	},
	multiplier: {
		description:
			"Says how much one written number stands for. It suits a column written in thousands or in 万元 (tens of thousands of yuan). With 10000, 1,234 reads 12,340,000. It replaces what a name such as `total_cents` says: 1 shows its numbers as written. The tooltip shows the value as written. Totals, groups and charts scale with it. Formulas read the value as written, convert columns of two scales before they meet, and keep the scale in their own column. It can't be 0."
	},
	view: {
		intro:
			"Forces how a structure is laid out. A structure that can't be laid out that way shows as detected.",
		each: {
			auto: 'Lays it out as detected',
			table: 'Shows one row per item or key',
			pivot:
				'Shows `{ a: {…}, b: {…} }` as one row per inner key, with a column each for `a` and `b`. Differences are highlighted.',
			list: "Shows a list's items one under another",
			object: 'Shows fields and their values',
			chips: 'Shows a list of simple values as chips',
			tiles:
				'Shows a list of objects as tiles in a grid, as a file manager shows icons. Each tile is named by its `"title"` field. It shows an image the item holds, or the icon its `"icons"` option gives.',
			sparkline:
				'Draws a list of 5 to 1,000 finite numbers as an inline sparkline with its last value beside it',
			json: "Writes the structure out as colored JSON, with Copy, whatever the file's format",
			code: 'Shows the text as written, colored, with comments and spacing kept, and with Copy. A markdown table shows with its pipes. A masked or selected document shows JSON instead.',
			graph:
				'Draws a table\'s items as links between its `"from"` and `"to"` columns, above the table',
			diff: 'Shows one table of what was added, removed and changed between two lists of items. It works on an object of exactly two lists, such as `{ "before": […], "after": […] }`. Items are matched by a key column. On an object of exactly two texts, it shows them side by side, line by line, with the changed words marked.'
		}
	},
	columns: listed(
		'Lists the table\'s columns, in the order they show. Set it on the table. "..." stands for the columns you don\'t name, in their own order: ["id", "..."] puts id first and keeps the rest. "…" counts as "..." too. Without "...", the columns you leave out are gone, also from the column chooser. To start a column hidden, set "hidden" on it. A nested field can be a column of its own:',
		[
			'"customer.name": a nested field.',
			'"items[].sku": every item\'s field, joined in one cell.'
		],
		'One you list after "..." shows beside the column it comes from. A currency conversion ("convert") makes its own, such as "amount_EUR", and "compute" its formulas\' columns, which you can list too. A list\'s total or the time between two dates is a formula: see "compute".'
	),
	check: {
		description:
			'Checks a column against a formula, by the column\'s name: { "total": "price * qty" }. Set it on the table. A cell that holds something else than the formula gives is flagged, and says what the formula gives. An empty cell shows what the formula gives, marked as worked out. Numbers are compared by their value. A formula that gives true or false is a condition the item must meet, such as "end >= start": the cell is flagged where it is false, an empty cell too, and nothing is filled. On a column of true and false it says what the cell should hold, as on any other. The formulas are written as those of "compute" are, and can read its columns.'
	},
	compute: listed(
		'Adds a column per formula, named by its key. Set it on the table. A formula names a field as it is, or in backticks when the name has spaces (`Unit price`), and can read the columns computed before it. For example:',
		[
			'"total": "price * qty"',
			'"name": "first + \' \' + last"',
			'"lines total": "sum(lines[].(price * qty))": a value per item of a list, added up.',
			'"refunds": "count(lines[refund])": the items a condition keeps.',
			'"late": "deliveredAt - placedAt > 3d": the time between two dates, against 3 days.',
			'"with VAT": "round(price * 1.21, 2)"'
		],
		'"columns" places the new columns like any other. A formula that has a mistake adds an empty column, and the page says what is wrong above the table. An item a formula fails for gets an empty cell.'
	),
	unnest: {
		description:
			'Makes one item per object in the table\'s nested lists, named in turn. Set it on the table. For example, ["departments", "projects"] makes one item per project. Each item starts with the parents it sits under.'
	},
	width: {
		description:
			"Sets a column's width in pixels, as dragging its edge does. Set it on a column."
	},
	description: {
		description:
			"Explains what the field means. It shows on hover over the field's name or its column's heading, and in the menu of either."
	},
	expected: {
		additionalProperties: {
			additionalProperties: {
				properties: {
					from: { description: 'The value before the change, as written.' },
					to: { description: 'The value after the change.' },
					note: { description: 'Why the change is expected.' }
				},
				description: 'The expected change to this field.'
			},
			description: 'The expected changes to one item, by field.'
		},
		description:
			'Lists the changes a reviewer expects, by each item\'s key, then by field. Set it on a comparison. For example: { "E17": { "salary": { "from": 3000, "to": 3300, "note": "Raise, HR ticket 412." } } }. A change that matches an expected one exactly shows as expected and doesn\'t count. Any other change to that value still counts. You can add them from a changed value\'s menu in the preview.'
	},
	notes: {
		additionalProperties: {
			oneOf: [
				{ description: 'A note on the whole item.' },
				{
					additionalProperties: {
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
		description:
			"Sets how many items a page holds. Set it on the table or tiles. Without it, the reader's Items per page setting decides, else 25, or 100 for tiles and for a table shown as a tree."
	},
	pager: {
		intro:
			"Sets where the page buttons sit, whatever the reader's display settings say. Set it on the table or tiles. Without it, the display settings decide.",
		each: {
			top: 'Above the table',
			bottom:
				'Below the table. The item count shows even when there is only one page.',
			both: 'Above and below the table',
			none: 'No pages. Every item is in one table, and only those on screen are drawn, as a file list scrolls. On paper, it is the first 1,000. This works for tables only. Cards and tiles still page.'
		}
	},
	valueDistribution: {
		description:
			"Shows or hides the small chart under each column heading: the shares of the column's most common values, or how its numbers or dates spread. Set it on the table. Unset, tables of 20 to 5,000 items show it; the 5,000 is the reader's Items read to judge columns. true shows it on bigger tables too, false hides it."
	},
	collapsed: {
		description:
			"Starts a section closed when true, or open when false. Set it on a field that holds a list or object. Without it, the document's top two levels start open, and so does a section that is all its parent holds."
	},
	dateFormat: {
		intro: "Sets how dates show. Without it, the reader's settings decide.",
		each: {
			auto: 'The date, and its time when the value has one',
			date: 'The date only',
			datetime: 'The date and the time',
			time: 'The time only',
			month: 'The month and year only, such as `Jan 2026`',
			relative: '"3 days ago", with the exact date on hover',
			iso: 'As ISO 8601, such as `2024-03-05T14:30:00Z`'
		}
	},
	sourceClock: {
		intro:
			'Says what a two-part clock under a duration counts. Without it, such a clock shows as written. The exception is a column where a clock with hours, such as `1:00:00` beside `45:00`, shows that the column is `m:ss`.',
		each: {
			'h:mm':
				"Hours and minutes, such as a flight's `2:15` or a timesheet's `7:30`",
			'm:ss': "Minutes and seconds, such as a track's `3:45`"
		}
	},
	sourceZone: {
		description:
			'Names the IANA time zone that date-times without an offset were written in. For example, "UTC" for Python\'s utcnow(), or "Europe/Prague" for a local MySQL DATETIME. With it, such a time shows in the reader\'s time zone and can read "3 hours ago". Without it, the time shows as written, because its moment is unknown.'
	},
	sourceLocale: {
		description:
			'Names the regional format the file is written in, such as "de-DE", where `1.234,50` is a number and `15.03.2024` a date. It says how numbers, dates, month names, a 12-hour clock and words such as `ja` and `nein` are read, in every text of the file: a CSV cell, a markdown table, a string in JSON. Numbers that JSON writes as numbers stay as they are. Reading is strict: a value written another way stays as written, and a note above the document names it. Dates in ISO 8601 read in every regional format. `values`, `tones` and `filter` still take a value as the file writes it. It never changes how values show, which is up to the reader. Without it, each column is worked out from its own values. Set it on "$".'
	},
	sourceDecimalSeparator: {
		intro:
			"Says which character stands before a column's decimals in the file. It wins over sourceLocale, and works without it. Set it on a column.",
		each: {
			',': '`1.420` is 1,420 and `1,42` is 1.42',
			'.': '`1.420` is 1.42 and `1,420` is 1,420'
		}
	},
	aggregate: {
		intro: 'Shows a total in the footer row. Set it on a column.',
		each: {
			count: 'How many items hold a value',
			distinct: 'How many different values there are',
			sum: 'The sum',
			avg: 'The average',
			min: 'The lowest value: the smallest number or the earliest date. Text has none.',
			max: 'The highest value: the largest number or the latest date. Text has none.',
			median:
				'The middle value, with half the items below it. Works for dates too.',
			stdev:
				'The sample standard deviation (n − 1), as Excel’s STDEV.S computes it. It says how far values lie from the average, in the column’s unit.',
			range: 'The highest value minus the lowest',
			p90: 'The value that 90 % of the items lie at or below, as Excel’s PERCENTILE.INC computes it. Needs 10 values.',
			p95: 'The value that 95 % of the items lie at or below. Needs 20 values.',
			p99: 'The value that 99 % of the items lie at or below. Needs 100 values.'
		}
	},
	mask: {
		intro:
			'Hides the value itself, in the data and not only on screen. Search, copies, charts and exported pages get only the mask. A list or object is redacted whole.',
		each: {
			redact: 'Shows a fixed-length `••••••••`, however long the value was',
			ends: 'Keeps the last letters and digits, a quarter of them and at most 4. Separators stay, as in `•••• •••• •••• 4242`.',
			prefix:
				"Keeps a secret's kind and first few characters, as in `sk_live_51Hx…`",
			email:
				"Keeps the first letter and the domain, as in `j•••@example.com`. A value that isn't an email is redacted."
		}
	},
	scale: {
		intro:
			'Colors each cell of a number column by its value. Set it on a number column.',
		each: {
			shade: 'Light to dark, from low to high',
			bar: 'A bar behind the value, starting from zero',
			diverge: 'Red below zero, blue above'
		}
	},
	range: {
		description:
			"Sets the values a column's color scale runs between, low to high, such as [1, 5] for a rating. The low value comes first. Set it on a number column. Without it, the scale runs from the column's lowest value to its highest."
	},
	convert: {
		description:
			'Adds a column in one currency beside a money column whose items use different currencies. Set it on that money column. The new column is keyed "<column>_<to>", for example "amount_EUR", and it totals, sorts and charts. The original column stays, and its "aggregate" moves to the new column. It needs "rate" or "rates". Items already in the "to" currency need no rate. Items that can\'t be converted are left out of totals.',
		properties: {
			to: {
				description: 'The ISO 4217 currency to convert to, for example "EUR".'
			},
			rate: {
				description:
					'Names the field on each item that holds its exchange rate. The amount is multiplied by it.'
			},
			divide: {
				description:
					'Divides by the rate instead of multiplying, for a rate given as units per "to" currency. Use it with "rate".'
			},
			rates: {
				description:
					'Gives a fixed table of rates, keyed by the currency the item\'s currency field names: currency, currencyCode, currency_code, curr or ccy. Each rate says how many units of "to" one unit of that currency is, for example { "CZK": 0.04 }.'
			}
		}
	},
	tileSize: {
		intro:
			'Sets how big the tiles are. Set it on a list with `"view": "tiles"`. Without it, they are medium.',
		each: {
			small: 'Small, with many to a row and small icons',
			medium: 'Medium',
			large: 'Large, with images big enough to tell apart'
		}
	},
	badge: {
		description:
			'Names the field that marks an item\'s tile with a small icon, where the item has a value in it. Set it on a list with "view": "tiles". That field\'s "icons" option picks the icon, and its "values" option the name shown on hover. For example, set "state" here and "icons": { "gone": "alert" } on the state field.'
	},
	icons: {
		additionalProperties: {
			intro: 'The icon of the tiles with this value.',
			each: {
				folder: 'folder',
				file: 'file',
				'file-text': 'file-text',
				'file-json': 'file-json',
				'file-code': 'file-code',
				table: 'table',
				image: 'image',
				music: 'music',
				video: 'video',
				archive: 'archive',
				'book-open': 'book-open',
				'file-plus': 'file-plus',
				'folder-plus': 'folder-plus',
				clipboard: 'clipboard',
				settings: 'settings',
				sparkles: 'sparkles',
				alert: 'alert',
				lock: 'lock'
			}
		},
		description:
			'Sets the icon an item\'s tile shows for each value of this column, for example { "folder": "folder", "json": "file-json" }. Set it on a column, with "view": "tiles" on the list. A tile whose item holds an image shows the image instead.'
	},
	tones: {
		additionalProperties: {
			intro: 'The color of the chips with this value.',
			each: {
				good: 'Good news, such as paid or done',
				bad: 'Bad news, such as failed or cancelled',
				warn: 'Needs a look, such as on hold or overdue',
				neutral: 'Neither, such as a draft or unknown'
			}
		},
		description:
			'Sets a color per value, for values shown as a chip or a yes/no mark, for example { "on hold": "warn" }. It does nothing on other values, so add "format": "chip" where they aren\'t chips already. The keys are values as written, not as shown; a number counts by its value, so 1.50 is "1.5".'
	},
	scatter: {
		properties: {
			x: { description: 'The number or date column across.' },
			y: { description: 'The number column up.' },
			color: { description: 'The column the dots are colored by.' },
			quadrants: {
				description:
					'Splits the plot into four quarters, with each dot named by its "title". Set true, or name the quarters in this order: top right, top left, bottom left, bottom right. For example, ["Build now", "Toys", "Drop", "Chores"].'
			},
			split: {
				properties: {
					x: { description: 'The value across where the plot splits.' },
					y: { description: 'The value up where the plot splits.' }
				},
				description:
					'Sets where each axis splits. Use it with "quadrants". Without it, an axis splits in the middle of the scale its values are on, such as 0–1, 1–5, 0–10 or 0–100. If none fits, it splits in the middle of their range. Dates across always split in the middle of their span.'
			}
		},
		description:
			'Plots the table\'s items as dots above it: a number or date column across, a number column up. Set it on the table. With "quadrants", it becomes a quadrant chart.'
	},
	values: {
		additionalProperties: wording('The text the value shows as.'),
		description:
			'Shows a value as other text, for example { "P": "Paid" }. The text can be given per language: { "P": { "en": "Paid", "cs": "Zaplaceno" } }. The value as written shows on hover. Two values given the same text each show the value after it, such as "Paid · P", and stay two values. "tones" and CSS still match the value as written, not the text. A number counts by its value: 1.50 and 1.5 are the same, and the key is written "1.5".'
	},
	weekHours: {
		description:
			"Shows a heatmap of when in the week this date column's moments fall: a row per weekday, a column per hour, the working week (Monday to Friday, 9:00 to 17:00) outlined. Set it on the table. A time written with an offset counts on its own clock."
	},
	groupBy: {
		description:
			'Opens the table grouped by this column, one group per value. Set it on the table. "chart", "measure" and "split" need it.'
	},
	tree: {
		description:
			'Nests the table\'s items as a tree, by the /-separated paths in this column, such as "docs/setup.md". Set it on the table. Each folder is a line that opens and closes. Each item is named by the last segment of its path. A path ending in a slash, such as "drafts/", is a folder of its own, shown even with nothing in it. A button switches between the tree and the flat table.'
	},
	period: {
		intro:
			'Sets the period each group spans, when `"groupBy"` names a date column. Each date counts in the period its cell shows. The chart above draws one bar or point per period, in time order. Without it, the period is the one that gives a handful to a few dozen groups over the span of the dates. That is a day up to 45 days, a week up to 26 weeks, a month up to 4 years, a quarter up to 12 years, and a year beyond. It is ignored unless the grouped column holds dates.',
		each: {
			day: 'A calendar day',
			week: 'An ISO week, starting on Monday',
			month: 'A calendar month',
			quarter: 'A quarter of the year',
			year: 'A calendar year',
			exact:
				'Makes each distinct value its own group, as for a column of text. The chart\'s bars are sorted by size, and `"line"` draws as bars.'
		}
	},
	sort: {
		items: {
			properties: {
				by: { description: 'The column to sort by.' },
				dir: {
					intro: 'Sets the direction, ascending unless `"desc"`.',
					each: {
						asc: 'Ascending, from A to Z, low to high, oldest first',
						desc: 'Descending, from Z to A, high to low, newest first'
					}
				}
			}
		},
		description:
			'Opens the table sorted by these columns. Set it on the table. Give a list of objects such as { "by": "amount", "dir": "desc" }, the column that sorts first first: each next one orders the items the ones before leave tied. Without "dir", a column sorts ascending.'
	},
	filter: {
		anyOf: [
			{ description: 'The values to keep. null keeps empty cells.' },
			{ description: 'Items whose value repeats.' },
			{ description: 'Empty cells, whether the field is missing, null or "".' },
			{ description: 'Cells that hold a value.' },
			{
				description: 'Empty cells of the kinds listed.',
				properties: {
					empty: {
						items: {
							intro: 'A kind of empty cell.',
							each: {
								missing: 'No such field',
								null: '`null`',
								emptyString: 'An empty string, `""`'
							}
						},
						description: 'Keeps empty cells of these kinds.'
					}
				}
			},
			{
				description: 'Values containing any of the texts.',
				properties: {
					contains: {
						description:
							'Keeps values containing any of these, ignoring case and accents.'
					}
				}
			},
			{
				description: 'Values equal to any of the texts.',
				properties: {
					equals: {
						description: 'Keeps values equal to any of these, ignoring case.'
					}
				}
			},
			{
				description: 'A range of numbers, with values left out.',
				properties: {
					min: { description: 'Keeps numbers from this one up.' },
					max: { description: 'Keeps numbers up to this one.' },
					except: { description: 'Leaves out these numbers.' }
				}
			},
			{
				description:
					'A range of days, with days left out, or a weekday and an hour.',
				properties: {
					from: { description: 'Keeps days from this one on, as yyyy-mm-dd.' },
					to: { description: 'Keeps days up to this one, as yyyy-mm-dd.' },
					weekday: {
						description:
							'Keeps the moments on this weekday: 1 is Monday, 7 is Sunday.'
					},
					hour: {
						description:
							'Keeps the moments in this hour of the day, 0 to 23. A time written with an offset counts on its own clock.'
					},
					except: { description: 'Leaves out these days, as yyyy-mm-dd.' }
				}
			},
			{
				description: 'Values to leave out.',
				properties: {
					except: { description: 'Leaves out these values.' }
				}
			}
		],
		...listed(
			'Opens the table filtered to what this says. Set it on a column. The reader can change or clear the filter. It takes one of these forms.',
			[
				'Values to keep, such as ["paid", "shipped"].',
				'{ "min", "max" } for a range of numbers.',
				'{ "from", "to" } for a range of days, and { "weekday", "hour" } for a time in the week.',
				'{ "except": [...] } for values to leave out.',
				'{ "contains": [...] } or { "equals": [...] } for text to match.',
				'"duplicates" for items whose value repeats.',
				'"empty" for empty cells of any kind, or "notEmpty" for cells that hold a value.',
				'{ "empty": [...] } for the kinds of empty cell to keep: "missing" (no such field), "null" and "emptyString" ("").'
			],
			'"contains" and "equals" stand alone, and so does "empty" with its kinds. "except" stands alone or with a number or day range.'
		)
	},
	chart: {
		intro:
			'Sets the chart shown above the groups. Set it on the table, with `"groupBy"`.',
		each: {
			bar: 'Horizontal bars, one for each group',
			column:
				'Vertical bars: the usual way to draw groups that are periods of time. A period without items leaves an empty place, unless there are too many to fit.',
			line: 'A line when grouped by date, otherwise horizontal bars. Each point stands at its date, so a period without items is as wide as it was long.',
			pie: "Each group's share of the whole",
			treemap:
				"Each group's share of the whole, as a rectangle sized by it. It shows every group, however many, the biggest first.",
			boxPlot: 'A box plot of each group\'s values in the `"measure"` column'
		}
	},
	measure: {
		anyOf: [
			{},
			{
				properties: {
					column: { description: 'The number column.' },
					currency: {
						description:
							'Takes only the amounts in this currency, for example "EUR".'
					}
				}
			},
			{
				properties: {
					column: { description: 'The number column.' },
					unit: {
						description:
							'Takes only the numbers in this unit, for example "kg", where a field beside each number states it.'
					}
				}
			}
		],
		description:
			'Names the number column whose sum per group the chart shows, whether or not the table totals it. Set it on the table, with "groupBy". Without it, the chart counts items. For "boxPlot", it names the number column whose values the box plots show. For a column of amounts in several currencies, you can take one currency\'s amounts alone: { "column": "amount", "currency": "EUR" }. For numbers whose unit a field beside them states, take one unit: { "column": "weight", "unit": "kg" }.'
	},
	split: {
		description:
			'Stacks each bar, or splits the line, by the values of this column. Set it on the table, with "groupBy" and a bars or line chart. Pick a column with 2 to 12 different values among the first 2,000 items.'
	},
	sourceLanguage: {
		description:
			'Names the source language of translations, for example "en": the placeholders of the other languages are compared with this one\'s. Set it on the object that holds the languages, or on "$" for files opened together. Without it, English is the source where it is nearly complete, else the language with the fewest missing texts.'
	},
	from: {
		description:
			'Names the column that holds one end of each item\'s link, for example "origin". Set it on the table, with "view": "graph" and "to".'
	},
	to: {
		description:
			'Names the column that holds the other end of each item\'s link, for example "destination". Set it on the table, with "view": "graph" and "from".'
	},
	compare: {
		description:
			'Sets how a comparison treats what this key matches, and everything inside it. Comparisons are files opened together, and the "pivot" and "diff" views. Set false to leave it out of the comparison: it still shows, marked as not compared, and never counts as a difference. That suits a timestamp or a request ID. On the comparison itself, the setting applies to every value; for files opened together, that key is "$". On a field name such as "updatedAt", or on a path, it applies to that field and what it holds. There it wins over the comparison\'s own setting. A path starts at the comparison, with * for each compared side and [] for every item. For example, "$.*.meta" in files opened together, or "$.*[].price" in a diff of two lists.',
		oneOf: [
			{},
			{
				properties: {
					unordered: {
						description:
							'Treats a list as holding the same items in any order when true. Use it for lists of values, such as tags. The items of a list of objects are matched in any order without it.'
					},
					by: {
						description:
							'Names the field that matches a list\'s objects, in any order, for example "sku". On a diff of two lists, it names the column that matches items. Items without a value in it are matched by what they hold. It applies to this list only, not to lists inside it.'
					},
					tolerance: {
						description:
							'Treats numbers at most this far apart as the same. For example, 0.01 lets 9.999 and 10 pass. As text, it is a share of the larger number: "1%" lets 990 and 1000 pass.'
					},
					ignoreCase: {
						description:
							'Treats text that differs only in letter case as the same when true, such as "Shipped" and "SHIPPED".'
					},
					trim: {
						description:
							'Treats text that differs only in spaces, tabs or line breaks at its ends as the same when true.'
					}
				}
			}
		]
	}
};

/** Gives the words of an option, with what installed plugins say of the formats and views they add. */
function textsOf(name: OptionName): unknown {
	const texts = OPTION_TEXTS[name];
	const added: [string, string][] = [];
	if (name === 'format')
		for (const k of valueKinds())
			if (k.fromOptions) added.push([k.kind, k.description ?? '']);
	if (name === 'view')
		for (const v of pluginViews())
			if (v.fromOptions) added.push([v.name, v.description ?? '']);
	if (!added.length) return texts;
	const choice = texts as ChoiceTexts<string>;
	return { ...choice, each: { ...choice.each, ...Object.fromEntries(added) } };
}

/** Builds each option's schema from its rules and words, the root's options too or not. */
function optionSchemas(root: boolean): Record<string, object> {
	return Object.fromEntries(
		(Object.keys(OPTIONS) as OptionName[])
			.filter((name) => root || !OPTIONS[name].root)
			.map((name) => [
				name,
				// Rules are a schema, and words laid over them only add to it.
				described(OPTIONS[name].rules(), textsOf(name), name) as object
			])
	);
}

const ENTRY_DESCRIPTION =
	'Sets how to show what the key matches, such as a value, a field, a table or its columns.';

/** Explains the file settings: what each does, in an aui file's `"$"` or an entry's. */
const FILE_SETTING_TEXTS: Record<FileSettingName, string> = {
	schema:
		'Names the JSON Schema of the data, by its path from this folder, such as "orders.schema.json", or by its web address. Values that break it are marked. A schema the data names itself wins over it. In a folder\'s aui.json, so does one beside the data file under its name.',
	match:
		'Names the data files in this folder the entry applies to. * stands for any run of characters and ? for one, so "statement-*.csv" matches every month\'s statement. A list matches any of its names. Letter case doesn\'t count.',
	files:
		'Gives options to some data files only: a list of entries, each written as an aui file is, with "match" in its "$" to name its files. For example: [{ "$": { "match": "statement-*.csv" }, "amount": { "format": "money" } }]. An entry\'s options lay over the rest of this aui file, the later entries winning. A folder\'s aui.json uses it for files that arrive under new names, such as a monthly export.'
};

/** Builds the schema of each file setting that `"$"` takes at `place`. */
const fileSettingSchemas = (place: 'file' | 'entry') =>
	Object.fromEntries(
		FILE_SETTING_NAMES.filter((name) => settingIn(name, place)).map((name) => [
			name,
			{
				description: FILE_SETTING_TEXTS[name],
				...FILE_SETTINGS[name].rules(),
				...(name === 'files' && { items: fileEntry() })
			}
		])
	);

/** Builds the schema of the options under a field's key. */
const fieldOptionsSchema = () => ({
	type: 'object',
	description: ENTRY_DESCRIPTION,
	additionalProperties: false,
	properties: optionSchemas(false)
});

/** Builds the schema of `"$"`, the one key that holds settings: of the document, and of the file at `place`. */
const rootSchema = (place: 'file' | 'entry') => ({
	type: 'object',
	description: `${ENTRY_DESCRIPTION} Here, the whole document.`,
	additionalProperties: false,
	properties: { ...optionSchemas(true), ...fileSettingSchemas(place) }
});

/** Builds the schema of one `files` entry: an aui file's own, whose `"$"` names the files it is for. */
const fileEntry = (): JsonSchema => ({
	type: 'object',
	description:
		'Holds options for the data files that "match" in its "$" names, laid over the rest of this aui file. It takes the same keys as the aui file itself.',
	required: [ROOT_KEY],
	properties: { [ROOT_KEY]: { ...rootSchema('entry'), required: ['match'] } },
	additionalProperties: fieldOptionsSchema()
});

/**
 * Builds the JSON Schema for the options editor, so it can check options and offer them as you type.
 * Options only the whole document takes (`heading`, `select`) are offered on `"$"` alone. It names
 * what the plugins installed when it is made offer: make it after installing them.
 */
export const auiSchema = () =>
	withMarkdown({
		type: 'object',
		...listed(
			'Sets options per key. Each key names what its options apply to.',
			[
				'A field name, such as "amount", matches that field at any depth.',
				'A path from the root matches the places it names. For example: "$.orders[].amount", "orders.*.amount", "orders[2].amount" for the third item only, or "$.labels[\'app.kubernetes.io/name\']" for a key with dots.',
				'"$" alone is the root, the whole document. Every setting goes inside it, "files" and "schema" too. Any other key names a field, whatever it is called.'
			],
			'Options you set on the table go on the list\'s own key. That is "$" when the document is the list, or "orders" or "$.orders" for { "orders": [...] }. Options you set on a column go on the field name, such as "amount", or on a path through every item, such as "$.orders[].amount". A path with an index is ignored inside a table. When several keys match, their options merge. Field names come first, then paths, with the most specific last.'
		),
		properties: {
			$: rootSchema('file')
		},
		additionalProperties: fieldOptionsSchema()
	});
