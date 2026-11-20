// Takes one help-desk record down six circles, the way real exports mangle data: a JSON object,
// stored in a CSV cell, the rows multiplied, the export cut short, the result base64-encoded,
// then pasted into a Markdown note. Each step is computed from the one before, so the landing
// page shows real escaping, a real cut and real base64, not text typed to look like them.

/** Holds one record of the help desk's log. Made up for the landing page. */
interface Fact {
	at: string;
	by: string;
	type: string;
	fact: string;
	quote: string;
}

/** Lists the rows the export holds, the one followed down last, so the cut lands in it. */
const ROWS: [id: number, fact: Fact][] = [
	[
		926,
		{
			at: '2026-11-09T16:40:00Z',
			by: 'support',
			type: 'refund',
			fact: 'Two lamps were backordered; the customer is refunded for both.',
			quote: 'Refunded 2 x lamp, order 40213.'
		}
	],
	[
		1766,
		{
			at: '2026-11-10T07:02:00Z',
			by: 'courier',
			type: 'delivery',
			fact: 'The parcel was left with a neighbour at number 12.',
			quote: 'Left with neighbour, no. 12.'
		}
	],
	[
		946,
		{
			at: '2026-11-10T08:15:00Z',
			by: 'customer',
			type: 'request',
			fact: 'The customer asks for printed assembly instructions, as none were in the parcel.',
			quote: 'There was no manual in the box.'
		}
	]
];

/** Names the words the export stops after, mid-word. */
const CUT_AFTER = 'There was no man';

/** Writes a value as one CSV field: quoted, every quote inside doubled. */
const csvField = (text: string) => `"${text.replaceAll('"', '""')}"`;

const [followedId, followed] = ROWS[ROWS.length - 1];
const csvRow = ([id, fact]: [number, Fact]) =>
	`${id},${csvField(JSON.stringify(fact))}`;

const json = JSON.stringify(followed, null, 2);
const oneRow = `id,fact\n${csvRow([followedId, followed])}`;
const allRows = `id,fact\n${ROWS.map(csvRow).join('\n')}`;
const base64 = btoa(allRows);
/**
 * Holds the base64 as the export left it: a column's length limit cut it, at an odd length as
 * limits fall anywhere, where its text reads as far as the followed row's quote, mid-word.
 */
const cut = base64.slice(
	0,
	Math.floor(((allRows.lastIndexOf(CUT_AFTER) + CUT_AFTER.length) * 4) / 3) + 1
);

/** Describes one circle: what happened to the file, and the file as it now reads. */
export interface Circle {
	title: string;
	text: string;
	file: string;
	/** Names the language a Markdown fence gives the file, in the note of the last circle. */
	lang?: string;
	/** Tells whether the file ends where the export was cut, so only its end shows. */
	cut?: boolean;
	/** Tells whether the file is too long to show whole, so it fades out after a few lines. */
	long?: boolean;
	/** Holds the email the file arrived in: shown as a mail client shows it, the file as its attachment. */
	email?: {
		from: string;
		to: string;
		subject: string;
		message: string;
		/** Names the attached file, and gives its size as a mail client writes it. */
		attachment: { name: string; size: string };
	};
}

/** Lists the five circles the export goes through before the note. */
const FIVE: Circle[] = [
	{
		title: 'A JSON of a fact',
		text: 'One record from a help desk: who said what, and when.',
		file: json,
		lang: 'json'
	},
	{
		title: 'Goes into a CSV',
		text: 'As the quote marks double, Excel starts to struggle.',
		file: oneRow,
		lang: 'csv'
	},
	{
		title: 'Times three',
		text: 'There is rarely just one row in a CSV.',
		file: allRows,
		lang: 'csv',
		long: true
	},
	{
		title: 'Goes into a database',
		text: 'In base64, to dodge the quote hell.',
		file: base64,
		lang: 'text',
		long: true
	},
	{
		title: 'Gets truncated at some point',
		text: 'Maybe it went through a VARCHAR column on the way out.',
		file: cut,
		lang: 'text',
		cut: true
	}
];

/**
 * Opens the sixth circle's note as the boss's chatbot writes it: an upbeat overview of the process that
 * says nothing, and then the raw dump. Labels in bold, not headings, so the viewer's outline lists only
 * the dump's five sections.
 */
const CHATBOT = `# Help desk, 10 November

Certainly! Here's a clear, structured overview of the help desk export issue, so your team can move forward with confidence. 🚀

**Summary**

The nightly export appears to have encountered a data formatting challenge. As records moved through several systems (JSON, CSV, database storage and export), encoding and length-related inconsistencies may have been introduced.

**Key considerations**

- Data integrity is essential for a seamless customer experience.
- Escaped quotation marks are a common and expected part of CSV workflows.
- Base64 encoding helps ensure data is stored safely and reliably.
- Field length limits can sometimes affect exported values.

**Recommended next steps**

1. Review the data below.
2. Identify the root cause.
3. Implement a robust, scalable fix.

Let me know if you'd like me to draft a summary for stakeholders! 😊

**Raw data**
`;

/** Names each of the five dumps as the chatbot labels them. */
const DUMP_LABELS = [
	'Original record (JSON)',
	'CSV export (single row)',
	'CSV export (all rows)',
	'Database value (base64)',
	'Exported value'
];

/**
 * Holds the sixth circle's file: the chatbot's Markdown note, the five above dumped below it, each a
 * section of its own (so the viewer's outline lists them all), its file in a fenced block.
 */
export const NOTE = [
	CHATBOT,
	...FIVE.map(
		(c, i) =>
			`## ${i + 1}. ${DUMP_LABELS[i]}\n\n\`\`\`${c.lang}\n${c.file}\n\`\`\`\n`
	)
].join('\n');

/** Names the note as a file: attached to the email, and opened in the viewer. */
export const NOTE_NAME = 'help-desk.md';

const KB = new Intl.NumberFormat('en', {
	style: 'unit',
	unit: 'kilobyte',
	maximumFractionDigits: 1
});

/**
 * Holds the note's hints, as a file beside it would: each table of records as cards, every field under
 * its row. Its blocks: the text, then a fence's data after each heading (1, 3, 5, 7, 9).
 */
export const NOTE_HINTS = JSON.stringify({
	'$.blocks[3].value': { cards: true },
	'$.blocks[5].value': { cards: true },
	'$.blocks[7].value': { cards: true },
	'$.blocks[9].value': { cards: true }
});

export const CIRCLES: Circle[] = [
	...FIVE,
	{
		title: 'And now it is your problem.',
		text: 'Dana has a chatbot doing her e-mails now. So you get it as a markdown file.',
		file: NOTE,
		long: true,
		email: {
			from: 'Dana, Head of Support',
			to: 'you',
			subject: 'Fwd: help desk export (again)',
			message: 'Can you take a look at it?',
			attachment: {
				name: NOTE_NAME,
				size: KB.format(new TextEncoder().encode(NOTE).length / 1000)
			}
		}
	}
];
