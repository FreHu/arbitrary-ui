// Messy data: values and files that aren't valid as they arrive (cut short, wrapped, framed,
// commented, repeated, garbled) and still read.
import { type Example } from './example.ts';

/**
 * Generates damaged data: values and files that aren't valid as they arrive (cut short, wrapped,
 * framed, commented, repeated, garbled) and still read. Each is the defect as a real tool
 * leaves it, on made-up data.
 */
export function messyData(): Example[] {
	const dir = 'messy-data';
	// Each defect on its own, for specs; out of the picker (see exampleGroups).
	const fixtures = 'fixtures';
	return [
		{
			file: `${fixtures}/aliases-that-expand-to-billions`,
			raw: { ext: 'yaml', text: aliasBombYaml() }
		},
		{
			file: `${fixtures}/cut-short-query-results`,
			data: cutShortQueryResults()
		},
		{ file: `${fixtures}/base64-from-a-database`, data: base64FromADatabase() },
		{
			file: `${fixtures}/images-damaged-in-export`,
			data: imagesDamagedInExport()
		},
		// What a database's export tool leaves in an encoded cell, three ways, each under its heading.
		{
			file: `${dir}/database-exports-gone-wrong`,
			data: {
				cutShortByAQueryTool: cutShortQueryResults(),
				base64WrappedOrCut: base64FromADatabase(),
				imagesExportedAsText: imagesDamagedInExport()
			},
			labels: {
				cutShortByAQueryTool: {
					cs: 'Zkrácené nástrojem pro dotazy',
					sk: 'Skrátené nástrojom na dotazy',
					uk: 'Обрізане інструментом запитів'
				},
				base64WrappedOrCut: {
					cs: 'Base64 zalomené nebo zkrácené',
					sk: 'Base64 zalomené alebo skrátené',
					uk: 'Base64, перенесене або обрізане'
				},
				imagesExportedAsText: {
					cs: 'Obrázky exportované jako text',
					sk: 'Obrázky exportované ako text',
					uk: 'Зображення, експортовані як текст'
				}
			}
		},
		{
			file: `${dir}/guarded-api-response`,
			raw: { ext: 'json', text: guardedApiResponse() }
		},
		{
			file: `${dir}/chunked-response-body`,
			raw: { ext: 'json', text: chunkedResponseBody() }
		},
		{
			file: `${dir}/config-with-comments`,
			raw: { ext: 'json', text: configWithComments() }
		},
		{
			file: `${dir}/repeated-keys`,
			raw: { ext: 'yaml', text: repeatedKeysYaml() }
		},
		{
			file: `${dir}/csv-with-gaps`,
			raw: { ext: 'csv', text: csvWithGaps() }
		},
		{
			file: `${dir}/log-with-stray-lines`,
			raw: { ext: 'log', text: logWithStrayLines() }
		}
	];
}

/** Generates what support learned about a ticket, the kind of list a database keeps as one JSON column. */
export function ticketFacts(ticket: number): Record<string, unknown>[] {
	const facts: [string, string, string, Record<string, unknown>?][] = [
		[
			'customer',
			'request',
			'The customer asks for printed assembly instructions, as none were in the parcel.',
			{ quote: 'There was no manual in the box at all' }
		],
		[
			'operator',
			'information',
			'Order #40213 totals 1,274.50 EUR, is paid by card, and includes two backordered lamps.',
			{ amount: 1274.5, currency: 'EUR' }
		],
		[
			'carrier',
			'delivery',
			'The second parcel left the warehouse on Monday and should arrive within three working days.',
			{ trackingNumber: `TRK${ticket}0048` }
		],
		[
			'customer',
			'complaint',
			'One lamp shade arrived cracked; the customer sent two photos and wants a replacement, not a refund.',
			{ photos: 2 }
		],
		[
			'operator',
			'promise',
			'A replacement shade ships with the backordered lamps, at no cost to the customer.',
			{ deadline: '2026-11-28' }
		]
	];
	return facts.map(([by, type, fact, extra], i) => ({
		at: `2026-11-${String(10 + i * 3).padStart(2, '0')}T${String(8 + i).padStart(2, '0')}:15:00Z`,
		by,
		type,
		fact,
		...extra
	}));
}

/** Encodes base64 as PostgreSQL's encode(), MySQL's TO_BASE64() and GNU base64 write it: 76 a line. */
export function base64Lines(text: string, width = 76): string {
	return Buffer.from(text)
		.toString('base64')
		.match(new RegExp(`.{1,${width}}`, 'g'))!
		.join('\n');
}

/**
 * Generates rows a query tool returned: `left(Facts, n)` cut the JSON where it was told to, and the
 * tool clipped the base64 cell to its first 200 characters, its line breaks drawn as ⏎.
 */
export function cutShortQueryResults() {
	// Lists where each row's cut falls: inside a string, inside a number, between two facts.
	const cuts: [number, (json: string) => number][] = [
		[946, (j) => j.indexOf('no manual') + 'no man'.length],
		[926, (j) => j.indexOf('1274.5') + '127'.length],
		[1766, (j) => j.indexOf('},{"at":"2026-11-16') + 2]
	];
	return cuts.map(([id, at]) => {
		const json = JSON.stringify(ticketFacts(id));
		return {
			id,
			factCount: ticketFacts(id).length,
			sample: json.slice(0, at(json)),
			sampleBase64: `${base64Lines(json).slice(0, 200).replaceAll('\n', '⏎')}…`
		};
	});
}

/** Generates settings a database export wrote as base64 in lines, and one a tool clipped too short to close. */
export function base64FromADatabase() {
	const settings = (theme: string, pageSize: number) =>
		JSON.stringify({
			theme,
			pageSize,
			notifications: { email: true, sms: false }
		});
	return [
		{
			user: 'ana.horvat',
			exportedBy: "PostgreSQL encode(settings, 'base64')",
			settings: base64Lines(settings('dark', 50))
		},
		{
			user: 'marek.novak',
			exportedBy: 'openssl base64 (64 a line, Windows line ends)',
			settings: base64Lines(settings('light', 25), 64).replaceAll('\n', '\r\n')
		},
		{
			user: 'jana.kral',
			exportedBy: 'a query tool that clips long cells',
			settings: `${Buffer.from(settings('system', 100)).toString('base64').slice(0, 36)}…`
		}
	];
}

/** Generates one small PNG, as three exports wrote its bytes into text. */
export function imagesDamagedInExport() {
	// Holds a 2×2 red PNG.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNAMDAwMAQ+ID/TbTWNsAAAAASUVORK5CYII=',
		'base64'
	);
	return [
		{
			product: 'Desk lamp',
			exportedAs: 'PostgreSQL bytea, hex',
			thumbnail: `\\x${png.toString('hex')}`
		},
		{
			product: 'Floor lamp',
			exportedAs: 'one character per byte (Latin-1)',
			thumbnail: png.toString('latin1')
		},
		{
			product: 'Lamp shade',
			exportedAs:
				'bytes read as UTF-8 text, which loses every byte that is not',
			thumbnail: png.toString('utf8')
		}
	];
}

/** Generates a response with the prefix some APIs put first so a script tag can't run it as JavaScript. */
export function guardedApiResponse() {
	const body = {
		orders: [
			{
				id: 40213,
				status: 'shipped',
				total: 1274.5,
				currency: 'EUR'
			},
			{
				id: 40214,
				status: 'pending',
				total: 89.9,
				currency: 'EUR'
			}
		],
		nextPage: null
	};
	return `)]}'\n${JSON.stringify(body, null, 2)}\n`;
}

/** Generates a response body saved from the wire with its HTTP chunk sizes still in it. */
export function chunkedResponseBody() {
	const json = JSON.stringify(
		{
			shipments: [
				{
					id: 'SHP-7781',
					carrier: 'DHL',
					parcels: 2,
					delivered: false
				},
				{
					id: 'SHP-7782',
					carrier: 'GLS',
					parcels: 1,
					delivered: true
				}
			]
		},
		null,
		2
	);
	const cut =
		json.indexOf('{ "id": "SHP-7782"') > 0 ? json.indexOf('"SHP-7782"') : 60;
	const chunks = [json.slice(0, cut), json.slice(cut)];
	return `${chunks
		.map((c) => `${Buffer.byteLength(c).toString(16)}\r\n${c}\r\n`)
		.join('')}0\r\n\r\n`;
}

/** Generates a config file with comments and trailing commas, as editors and many tools allow (JSONC). */
export function configWithComments() {
	return `{
	// Where the shop's API lives; staging until the launch.
	"apiUrl": "https://staging.example.com/v2",
	"timeoutSeconds": 30,
	/* Retries back off: 1 s, 2 s, 4 s. */
	"retry": {
		"attempts": 3,
		"backoffSeconds": [1, 2, 4],
	},
	"features": {
		"newCheckout": true, // on for everyone since November
		"giftCards": false,
	},
}
`;
}

/**
 * Generates a YAML file of ten short lines whose anchors each repeat the one before ten times: read
 * out, ten billion entries. A YAML alias bomb, as a templated pipeline config can turn into one.
 */
export function aliasBombYaml() {
	const lines = ['# Each list repeats the one before it ten times.'];
	lines.push(`step0: &step0 [${Array(10).fill('build').join(', ')}]`);
	for (let i = 1; i < 10; i++)
		lines.push(
			`step${i}: &step${i} [${Array(10)
				.fill(`*step${i - 1}`)
				.join(', ')}]`
		);
	return `${lines.join('\n')}\n`;
}

/** Generates a YAML config where a key is written twice, which most YAML parsers refuse. */
export function repeatedKeysYaml() {
	return `service: order-sync
schedule: "*/15 * * * *"
timeoutSeconds: 30
database:
  host: db.internal
  port: 5432
  port: 6432
notify:
  email: ops@example.com
timeoutSeconds: 120
`;
}

/** Generates a spreadsheet export: a byte-order mark, a blank and a repeated header, a blank line. */
export function csvWithGaps() {
	return `\uFEFFOrder,Customer,,Total,Total,Status
40213,Ana Horvat,gift,1274.50,EUR,shipped
40214,Marek Novák,,89.90,EUR,pending

40215,Jana Král,,312.00,EUR,refunded
40216,Tomáš Beneš,urgent,45.00,EUR,cancelled
`;
}

/** Generates JSON lines with what else a process prints between them: a banner, a stack trace. */
export function logWithStrayLines() {
	const line = (time: string, level: string, msg: string, extra = {}) =>
		JSON.stringify({
			time,
			level,
			msg,
			...extra
		});
	return [
		'=== order-sync 4.2.1 starting ===',
		line('2026-11-16T08:00:00Z', 'info', 'Connected to the database', {
			host: 'db.internal'
		}),
		line('2026-11-16T08:00:02Z', 'info', 'Synced orders', { count: 42 }),
		line('2026-11-16T08:15:01Z', 'error', 'Sync failed', { order: 40215 }),
		'Error: connect ETIMEDOUT 10.0.0.12:5432',
		'    at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1595:16)',
		line('2026-11-16T08:15:31Z', 'warn', 'Retrying', { attempt: 2 }),
		line('2026-11-16T08:15:33Z', 'info', 'Synced orders', { count: 3 }),
		''
	].join('\n');
}
