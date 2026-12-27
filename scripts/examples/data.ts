// Made-up data the examples are built from, seeded so every run writes the same files.
import {
	cents,
	CITIES,
	DAY,
	HOUR,
	logTimes,
	MINUTE,
	random,
	type Random,
	round
} from '../lib/random-data.ts';
import {
	clfTime,
	csv,
	logbackTime,
	logfmt,
	slug,
	syslogTime,
	xmlElement,
	xmlText
} from '../lib/text-formats.ts';
import { formatAui } from './core.ts';
import { auiFile } from './aui-file.ts';
import { layOutJson } from '../lib/json-layout.ts';

export type AuiOptions = Parameters<typeof formatAui>[0];

/**
 * Words `name` for a thing (a product, a file). The tables' `aui.json` words it for a person,
 * as most of their names are; an example of things says so in its own labels.
 */
export const THING_NAME = {
	name: {
		cs: 'Název',
		sk: 'Názov',
		uk: 'Назва'
	}
};

/** Lists statuses most common first, since `pick` favours the start of a list. */
export const STATUSES = [
	'delivered',
	'shipped',
	'paid',
	'pending',
	'refunded',
	'cancelled'
];

export function orders(count: number) {
	const r = random(7);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 1);
	return Array.from({ length: count }, (_, i) => ({
		id: 100000 + i,
		orderNumber: `ORD-${2026}${String(i + 1).padStart(5, '0')}`,
		customer: r.person().name,
		city: pick(CITIES),
		status: pick(STATUSES),
		items: 1 + Math.floor(r.small() * 9),
		amount: cents(r.small() * 2500),
		currency: pick(['EUR', 'CZK', 'USD']),
		createdAt: new Date(r.time(start, 280 * DAY)).toISOString(),
		express: r.chance(0.3)
	}));
}

/**
 * Generates the same order fetched twice from an API, as a regression check compares the calls: the request
 * id and the time always differ, the warehouses and the lines come back in another order, a price
 * picks up a rounding error, the status its capitals and a note a trailing space. The aui file
 * beside them says each of those doesn't count; what's left is the delivery date that moved.
 */
export function apiResponsesCompared(withRules = true) {
	const response = (second: boolean) => ({
		requestId: second ? 'req_b81e04d6' : 'req_7f3a9c21',
		timestamp: second ? '2026-11-10T09:14:41.097Z' : '2026-11-10T09:14:03.512Z',
		order: {
			id: 'ORD-1042',
			status: second ? 'Shipped' : 'shipped',
			customer: {
				id: 'CUS-2201',
				name: 'Jana Nováková',
				email: 'jana.novakova@example.com'
			},
			note: second ? 'Leave at the door ' : 'Leave at the door',
			warehouses: second ? ['OSR', 'PRG', 'BRQ'] : ['PRG', 'BRQ', 'OSR'],
			lines: (() => {
				const lines = [
					{
						sku: 'TEA-GRN-100',
						name: 'Green tea',
						qty: 2,
						price: 6.4
					},
					{
						sku: 'MUG-CER-350',
						name: 'Ceramic mug',
						qty: 1,
						price: second ? 12.501 : 12.5
					},
					{
						sku: 'HON-ACA-250',
						name: 'Acacia honey',
						qty: 3,
						price: 8.9
					}
				];
				return second ? [...lines].reverse() : lines;
			})(),
			total: second ? 52.001 : 52,
			currency: 'EUR',
			shipping: {
				carrier: 'PPL',
				trackingNumber: '40512378961',
				estimatedDelivery: second ? '2026-11-14' : '2026-11-12'
			}
		}
	});
	if (!withRules)
		return {
			'get-order.first-call.json': response(false),
			'get-order.second-call.json': response(true)
		};
	return {
		'get-order.first-call.json': response(false),
		'get-order.second-call.json': response(true),
		'get-order.aui.json': {
			$: { compare: { tolerance: 0.01, trim: true } },
			requestId: { compare: false },
			timestamp: { compare: false },
			status: { compare: { ignoreCase: true } },
			warehouses: { compare: { unordered: true } }
		}
	};
}

/**
 * Generates a shop's orders and the invoices made from them, sharing their fields' names, worded in English,
 * Czech and Slovak by one aui.json for the folder; orders.aui.json labels the orders' status its own way. The invoices come with the date they were issued, so the two aren't compared row by row.
 */
export function ordersAndInvoices() {
	const r = random(66);
	const { pick } = r;
	const start = Date.UTC(2026, 8, 1);
	const orders = Array.from({ length: 8 }, (_, i) => ({
		orderNumber: `ORD-2026${String(i + 1).padStart(5, '0')}`,
		customer: r.person().name,
		city: pick(CITIES),
		status: pick(['delivered', 'shipped', 'paid', 'cancelled']),
		amount: cents(r.small() * 900),
		placed: new Date(r.time(start, 30 * DAY)).toISOString().slice(0, 10)
	}));
	const invoices = orders
		.filter((o) => o.status !== 'cancelled')
		.map((o, i) => ({
			invoiceNumber: `INV-2026${String(i + 1).padStart(4, '0')}`,
			orderNumber: o.orderNumber,
			customer: o.customer,
			status: pick(['paid', 'due', 'overdue']),
			amount: o.amount,
			due: new Date(Date.parse(o.placed) + 14 * DAY).toISOString().slice(0, 10)
		}));
	return {
		'orders.json': orders,
		'invoices.json': { issued: '2026-10-01', invoices },
		'aui.json': auiFile(
			{},
			{
				orderNumber: {
					en: 'Order',
					cs: 'Objednávka',
					sk: 'Objednávka'
				},
				invoiceNumber: {
					en: 'Invoice',
					cs: 'Faktura',
					sk: 'Faktúra'
				},
				placed: {
					en: 'Placed',
					cs: 'Objednáno',
					sk: 'Objednané'
				},
				due: {
					en: 'Due',
					cs: 'Splatnost',
					sk: 'Splatnosť'
				},
				issued: {
					en: 'Issued',
					cs: 'Vystaveno',
					sk: 'Vystavené'
				},
				customer: { cs: 'Zákazník', sk: 'Zákazník' },
				city: { cs: 'Město', sk: 'Mesto' },
				amount: { cs: 'Částka', sk: 'Suma' },
				status: {
					cs: {
						label: 'Stav',
						values: {
							delivered: 'doručeno',
							shipped: 'odesláno',
							paid: 'zaplaceno',
							cancelled: 'zrušeno',
							due: 'k úhradě',
							overdue: 'po splatnosti'
						}
					},
					sk: {
						label: 'Stav',
						values: {
							delivered: 'doručené',
							shipped: 'odoslané',
							paid: 'zaplatené',
							cancelled: 'zrušené',
							due: 'na úhradu',
							overdue: 'po splatnosti'
						}
					}
				}
			}
		),
		'orders.aui.json': auiFile(
			{},
			{
				status: {
					en: 'Order status',
					cs: 'Stav objednávky',
					sk: 'Stav objednávky'
				}
			}
		)
	};
}

/** Orders as `mongoexport` writes them: Extended JSON for ids, dates and exact numbers. */
export function mongoOrders() {
	return orders(6).map((o, i) => ({
		_id: {
			$oid: `65e6f1a2c3b4d5e6f7a8${String(o.id).padStart(6, '0')}`.slice(-24)
		},
		orderNumber: o.orderNumber,
		customer: o.customer,
		status: o.status,
		items: o.items,
		total: { $numberDecimal: o.amount.toFixed(2) },
		currency: o.currency,
		// Mongo writes dates outside 1970–9999 as milliseconds; some tools always do.
		createdAt: {
			$date:
				i === 1 ? { $numberLong: String(Date.parse(o.createdAt)) } : o.createdAt
		},
		// Past 2^53: exact only as text.
		sequence: { $numberLong: String(9007199254740993n + BigInt(i)) }
	}));
}

/** Generates the same orders as a DynamoDB Scan returns them: every value tagged with its type. */
export function dynamoScan() {
	const items = orders(6).map((o) => ({
		pk: { S: `ORDER#${o.orderNumber}` },
		customer: { S: o.customer },
		status: { S: o.status },
		items: { N: String(o.items) },
		total: { N: o.amount.toFixed(2) },
		currency: { S: o.currency },
		createdAt: { S: o.createdAt },
		express: { BOOL: o.express },
		note: o.express ? { S: 'Leave at the door' } : { NULL: true },
		address: { M: { city: { S: o.city }, country: { S: 'CZ' } } }
	}));
	return {
		Items: items,
		Count: items.length,
		ScannedCount: items.length
	};
}

/** Generates the same orders from Firestore's REST API: documents with typed fields one level down. */
export function firestoreDocuments() {
	const place = [
		[50.0755, 14.4378],
		[49.1951, 16.6068],
		[49.7384, 13.3736]
	];
	return {
		documents: orders(6).map((o, i) => ({
			name: `projects/shop/databases/(default)/documents/orders/${o.orderNumber}`,
			fields: {
				customer: { stringValue: o.customer },
				status: { stringValue: o.status },
				items: { integerValue: String(o.items) },
				total: { doubleValue: o.amount },
				currency: { stringValue: o.currency },
				placedAt: { timestampValue: o.createdAt },
				express: { booleanValue: o.express },
				shipTo: {
					geoPointValue: {
						latitude: place[i % 3][0],
						longitude: place[i % 3][1]
					}
				},
				tags: {
					arrayValue: o.express ? { values: [{ stringValue: 'express' }] } : {}
				}
			},
			createTime: o.createdAt,
			updateTime: o.createdAt
		}))
	};
}

/** Generates sales lines for the chart examples: uneven regions and channels, so the bars differ. */
export function sales(count: number) {
	const r = random(23);
	const { weighted } = r;
	const start = Date.UTC(2025, 0, 1);
	return Array.from({ length: count }, (_, i) => {
		const [, product, price] = r.pick(PRODUCTS);
		const units = r.int(1, 6);
		return {
			id: 5000 + i,
			date: new Date(r.time(start, 540 * DAY, DAY)).toISOString().slice(0, 10),
			region: weighted([
				['Central Europe', 5],
				['Nordics', 3],
				['Iberia', 2],
				['Balkans', 1.5],
				['Baltics', 1]
			]),
			channel: weighted([
				['Online', 5],
				['Store', 3],
				['Partner', 1.5]
			]),
			product,
			units,
			revenue: cents(units * price * r.between(0.85, 1.15))
		};
	});
}

/**
 * Generates a site's daily visitors per channel over four months: weekends dip, organic grows, a paid
 * campaign spikes for two weeks. Too many periods for columns to read; lines do. Three weeks in March
 * weren't counted: the line's dates keep the width of the pause.
 */
export function dailyTraffic() {
	const r = random(37);
	// Whole weeks from a Monday: a last week cut short would read as a collapse.
	const start = Date.UTC(2026, 1, 2);
	const days = 17 * 7;
	const channels: [string, number, number][] = [
		// Name, visitors on day one, growth per day.
		['Organic search', 900, 4],
		['Paid ads', 400, 0],
		['Social', 250, 1.5]
	];
	return Array.from({ length: days }, (_, d) => {
		const day = new Date(start + d * DAY);
		const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
		return channels.map(([channel, base, growth]) => {
			const campaign = channel === 'Paid ads' && d >= 60 && d < 74 ? 2.6 : 1;
			const visitors = Math.round(
				(base + growth * d)
					* (weekend ? 0.62 : 1)
					* campaign
					* r.between(0.9, 1.1)
			);
			return {
				date: day.toISOString().slice(0, 10),
				channel,
				visitors,
				signups: Math.round(visitors * r.between(0.018, 0.03))
			};
		});
	})
		.filter((_, d) => d < 28 || d >= 49)
		.flat();
}

/**
 * Generates flats for sale: price rises with floor area, at a different rate per city, so the dots form a
 * band per color. A few overpriced outliers stand apart.
 */
export function flats() {
	const r = random(38);
	const cities: [string, number, number][] = [
		// City, price per m², weight.
		['Prague', 5200, 5],
		['Brno', 3600, 3],
		['Ostrava', 1900, 2],
		['Plzeň', 2800, 1.5]
	];
	const byWeight = cities.map((c): [typeof c, number] => [c, c[2]]);
	return Array.from({ length: 300 }, (_, i) => {
		const [city, perM2] = r.weighted(byWeight);
		const rooms = 1 + Math.floor(r.small() * 5);
		const area = Math.round(22 + rooms * 18 + r() * 20);
		const outlier = r.chance(0.02) ? 1.6 : 1;
		return {
			id: `FL-${1000 + i}`,
			city,
			rooms,
			area,
			price:
				Math.round((area * perM2 * r.between(0.85, 1.15) * outlier) / 100)
				* 100,
			floor: r.int(0, 8)
		};
	});
}

/** Generates a watchlist: each stock's last 30 closing prices, a random walk with its own drift and swing. */
export function watchlist() {
	const r = random(39);
	const stocks: [string, string, number, number, number][] = [
		// Symbol, name, start price, drift per day, swing per day.
		['NRDC', 'Nordic Cables', 42, 0.006, 0.015],
		['ALPS', 'Alpine Solar', 118, -0.004, 0.025],
		['BRWN', 'Brno Wind', 23.5, 0.001, 0.01],
		['TATR', 'Tatra Logistics', 310, 0.002, 0.008],
		['DANU', 'Danube Foods', 67, -0.001, 0.012],
		['MORA', 'Morava Chips', 15.2, 0.012, 0.04],
		['VLTV', 'Vltava Bank', 88, 0, 0.006],
		['KRKN', 'Krkonoše Pharma', 154, -0.008, 0.02]
	];
	return stocks.map(([symbol, name, start, drift, swing]) => {
		const closes = r.walk(start, 30, drift, swing).map(cents);
		const last = closes.at(-1)!;
		return {
			symbol,
			name,
			price: last,
			change: round((last - closes[0]) / closes[0], 3),
			last30Days: closes
		};
	});
}

/**
 * Generates a made-up stock's trading days as an exchange's API sends them: the day, the first, highest,
 * lowest and last price, and how many shares changed hands, more on days that moved a lot.
 */
export function dailyCandles() {
	const r = random(79);
	const days: number[] = [];
	for (let t = Date.UTC(2026, 5, 1); days.length < 90; t += 86_400_000) {
		const weekday = new Date(t).getUTCDay();
		if (weekday !== 0 && weekday !== 6) days.push(t);
	}
	let close = 42;
	return days.map((t) => {
		const open = cents(close * (1 + r.normal() * 0.004));
		// The day's trades as a walk from the open: its high and low are where it went.
		const path = [open, ...r.walk(open, 24, 0.00005, 0.007)];
		close = path.at(-1)!;
		const move = Math.abs(close - open) / open;
		return {
			date: new Date(t).toISOString().slice(0, 10),
			open,
			high: cents(Math.max(...path)),
			low: cents(Math.min(...path)),
			close: cents(close),
			volume: Math.round(120_000 * (1 + move * 60) * (0.7 + r.small()))
		};
	});
}

/**
 * Generates parcel deliveries: each carrier with its own typical time and how much it varies, a few parcels
 * stuck for days. A sum or an average per carrier would hide all of that.
 */
/**
 * Lists feature ideas with the average of a team's votes, 1 to 5, on how useful each is and how cool:
 * a quadrant chart's points, a few in every quarter and some close together.
 */
export function featureIdeas() {
	const ideas: [string, string, number, number][] = [
		// Feature, area, useful, cool.
		['CSV export', 'Data', 4.6, 2.1],
		['Dark mode', 'Look', 3.1, 4.4],
		['Keyboard shortcuts', 'Speed', 4.2, 3.6],
		['Undo history', 'Editing', 4.7, 3.2],
		['Animated charts', 'Look', 1.8, 4.6],
		['Saved filters', 'Data', 4.1, 2.6],
		['Emoji reactions', 'Social', 1.6, 3.4],
		['Offline mode', 'Speed', 3.9, 4.1],
		['Custom themes', 'Look', 2.4, 4.2],
		['Audit log', 'Data', 3.7, 1.4],
		['Live cursors', 'Social', 2.9, 4.8],
		['Print layout', 'Data', 3.3, 1.7],
		['Sound effects', 'Look', 1.2, 2.2],
		['Spreadsheet import', 'Data', 4.4, 2.9],
		['Achievement badges', 'Social', 1.5, 2.6],
		['Command palette', 'Speed', 3.8, 4.3],
		['Weekly digest email', 'Social', 2.2, 1.6],
		['Two-factor sign-in', 'Data', 4.0, 1.9]
	];
	return ideas.map(([feature, area, useful, cool], i) => ({
		id: i + 1,
		feature,
		area,
		useful,
		cool
	}));
}

/**
 * Builds a month's cloud bill as its line items: a service, what of it was used (SKU), a region and
 * the cost. A few services cost most of it and a long tail costs little each, as a real bill runs:
 * too many groups for a pie, which a treemap shows whole.
 */
export function cloudBill() {
	const r = random(31);
	const services: [string, number, string[]][] = [
		// Service, its rough monthly cost in USD, what is billed under it.
		[
			'Compute',
			18400,
			['On-demand instances', 'Reserved instances', 'Spot instances']
		],
		['Kubernetes', 9600, ['Cluster management', 'Worker nodes']],
		[
			'Database',
			8200,
			['Instance hours', 'Storage', 'Backups', 'I/O requests']
		],
		[
			'Object storage',
			5100,
			['Standard storage', 'Infrequent access', 'Requests']
		],
		['Data transfer', 4300, ['Internet egress', 'Inter-region', 'Inter-zone']],
		['Content delivery', 2900, ['Requests', 'Edge traffic']],
		['Load balancing', 2100, ['Load balancer hours', 'Processed traffic']],
		['Data warehouse', 1900, ['Queries', 'Storage']],
		['Logging', 1500, ['Ingestion', 'Retention']],
		['Cache', 1200, ['Node hours']],
		['Monitoring', 980, ['Metrics', 'Alerts', 'Dashboards']],
		['NAT gateway', 760, ['Gateway hours', 'Processed traffic']],
		['Serverless functions', 640, ['Invocations', 'Compute time']],
		['Message queues', 420, ['Requests']],
		['Search', 390, ['Instance hours', 'Storage']],
		['Container registry', 260, ['Storage', 'Transfer']],
		['Machine learning', 240, ['Training hours', 'Endpoints']],
		['Backup', 210, ['Snapshot storage']],
		['Secrets manager', 120, ['Secrets', 'API calls']],
		['Email delivery', 95, ['Messages']],
		['Key management', 70, ['Keys', 'Requests']],
		['DNS', 48, ['Hosted zones', 'Queries']],
		['VPN', 36, ['Connection hours']],
		['Certificates', 12, ['Private certificates']]
	];
	const regions: [string, number][] = [
		['eu-central', 6],
		['us-east', 3],
		['ap-southeast', 1]
	];
	const rows: Record<string, unknown>[] = [];
	for (const [service, monthly, skus] of services)
		for (const sku of skus)
			for (const [region, weight] of regions) {
				// A service runs mostly where the customers are; some SKUs aren't used in every region.
				if (region !== 'eu-central' && r.chance(0.35)) continue;
				const share = weight / 10 / skus.length;
				rows.push({
					id: `LI-${String(rows.length + 1).padStart(4, '0')}`,
					service,
					sku,
					region,
					cost: cents(monthly * share * r.between(0.6, 1.4))
				});
			}
	return rows;
}

export function deliveries(count: number) {
	const r = random(40);
	const carriers: [string, number, number, number][] = [
		// Carrier, typical hours, spread (log scale), weight.
		['Swift Post', 22, 0.25, 4],
		['Parcel One', 30, 0.45, 3],
		['EuroLink', 44, 0.35, 2],
		['Budget Freight', 70, 0.6, 1.5],
		['Same Day Courier', 6, 0.3, 1]
	];
	const byWeight = carriers.map((c): [typeof c, number] => [c, c[3]]);
	const start = Date.UTC(2026, 4, 4);
	return Array.from({ length: count }, (_, i) => {
		const [carrier, typical, sd] = r.weighted(byWeight);
		const stuck = r.chance(0.02) ? r.between(4, 8) : 1;
		return {
			id: `PCL-${70000 + i}`,
			carrier,
			shippedAt: new Date(r.time(start, 60 * DAY, HOUR)).toISOString(),
			weightKg: round(0.3 + r.small() * 20, 1),
			// Log-normal: normal noise, exponentiated.
			hours: round(typical * Math.exp(r.normal() * sd) * stuck, 1)
		};
	});
}

/**
 * Generates a shop's order export with three mistakes in 1,200 rows, as exports have them: a misspelt
 * status, an order without its customer's email, an amount left null. The schema written from it
 * holds anyway and names them.
 */
export function exportedOrders() {
	const r = random(62);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 1);
	const rows = Array.from({ length: 1200 }, (_, i) => {
		const person = r.person();
		const placed = r.time(start, 280 * DAY, MINUTE);
		const status = pick(STATUSES);
		const sent = ['shipped', 'delivered'].includes(status);
		return {
			orderNumber: `SO-${String(40001 + i)}`,
			placedAt: new Date(placed).toISOString(),
			status,
			channel: pick(['web', 'app', 'store', 'phone']),
			customer: {
				name: person.name,
				email: person.email,
				country: pick(['CZ', 'SK', 'AT', 'DE', 'PL'])
			},
			items: 1 + Math.floor(r.small() * 6),
			amount: cents(15 + r.small() * 1200),
			currency: pick(['EUR', 'CZK']),
			...(r.chance(0.08)
				? { coupon: pick(['SPRING10', 'WELCOME', 'VIP']) }
				: {}),
			...(sent
				? {
						trackingUrl: `https://track.example.com/p/${(placed % 1e9).toString(36).toUpperCase()}`
					}
				: {}),
			...(status === 'delivered'
				? {
						deliveredOn: new Date(placed + r.int(1, 6) * DAY)
							.toISOString()
							.slice(0, 10)
					}
				: {})
		};
	});
	rows[211].status = 'shiped';
	delete (rows[534].customer as { email?: string }).email;
	(rows[987] as { amount: number | null }).amount = null;
	return rows;
}

export const EXPORTED_ORDERS = exportedOrders();

/** Generates an old system's order export: terse keys and one-letter codes, readable only with its schema. */
export function legacyOrders() {
	const r = random(41);
	const { pick } = r;
	const start = Date.UTC(2026, 2, 1);
	return Array.from({ length: 120 }, (_, i) => ({
		ord_no: `A${String(880001 + i).padStart(7, '0')}`,
		cust: r.person().name,
		st: pick(['P', 'P', 'P', 'S', 'S', 'D', 'C']),
		chan: pick(['W', 'W', 'W', 'S', 'T']),
		amt: cents(20 + r.small() * 900),
		ccy: pick(['EUR', 'EUR', 'EUR', 'CZK']),
		ts: new Date(r.time(start, 45 * DAY, MINUTE)).toISOString(),
		upd_by: pick(['batch', 'batch', 'jnovak', 'pkral'])
	}));
}

export const LEGACY_ORDERS_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Order export',
	type: 'array',
	items: { $ref: '#/$defs/order' },
	$defs: {
		order: {
			type: 'object',
			required: ['ord_no', 'st', 'amt', 'ccy', 'ts'],
			properties: {
				ord_no: { type: 'string', title: 'Order number' },
				ts: {
					type: 'string',
					format: 'date-time',
					title: 'Placed',
					description: 'When the customer confirmed the order, in UTC'
				},
				cust: { type: 'string', title: 'Customer' },
				st: {
					title: 'Status',
					description: 'Where the order is in fulfilment',
					oneOf: [
						{ const: 'P', title: 'Paid' },
						{ const: 'S', title: 'Shipped' },
						{ const: 'D', title: 'Delivered' },
						{ const: 'C', title: 'Cancelled' }
					]
				},
				amt: {
					type: 'number',
					title: 'Amount',
					description: 'Order total including VAT, in the order currency'
				},
				ccy: {
					type: 'string',
					enum: ['EUR', 'CZK'],
					title: 'Currency'
				},
				chan: {
					type: 'string',
					enum: ['W', 'S', 'T'],
					'x-enumNames': ['Web shop', 'Store', 'Telephone'],
					title: 'Channel'
				},
				upd_by: {
					type: 'string',
					title: 'Last changed by',
					description: 'A user name, or "batch" for the nightly import'
				}
			}
		}
	}
};

/**
 * Holds an accounting system's definitions, shared by its exports' schemas as `common.schema.json`:
 * generated schemas split this way, each type once, referred to from every document that uses it.
 */
export const ACCOUNTING_COMMON_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	$id: 'common.schema.json',
	title: 'Shared accounting types',
	$defs: {
		date: { type: 'string', format: 'date' },
		amount: {
			type: 'number',
			description: 'In the document currency, rounded to cents'
		},
		currency: {
			type: 'string',
			enum: ['EUR', 'CZK'],
			title: 'Currency'
		},
		documentStatus: {
			title: 'Status',
			description: 'Where the document is in its life',
			oneOf: [
				{ const: 'D', title: 'Draft' },
				{ const: 'S', title: 'Sent' },
				{ const: 'P', title: 'Paid' },
				{ const: 'O', title: 'Overdue' }
			]
		},
		party: {
			type: 'object',
			properties: {
				nm: { type: 'string', title: 'Name' },
				vat: {
					type: 'string',
					title: 'VAT ID',
					description: 'Country prefix and number, as on the VIES register'
				},
				addr: { $ref: '#/$defs/address' }
			}
		},
		address: {
			type: 'object',
			title: 'Address',
			properties: {
				cty: { type: 'string', title: 'City' },
				ctry: {
					type: 'string',
					title: 'Country',
					description: 'ISO 3166-1 alpha-2 code'
				}
			}
		}
	}
};

export const COMMON = 'common.schema.json#/$defs';

/** Generates a customer in an accounting export's form: terse keys, an address nested in it. */
export function accountingParty(r: Random) {
	const p = r.person();
	const ctry = r.pick(['CZ', 'CZ', 'SK', 'AT', 'DE']);
	return {
		nm: `${p.last} ${r.pick(['s.r.o.', 'a.s.', 'GmbH', 'Trading'])}`,
		vat: `${ctry}${r.int(10000000, 99999999)}`,
		addr: { cty: r.pick(CITIES), ctry }
	};
}

/** Generates issued invoices from an accounting system, readable through a schema that shares its types. */
export function invoices() {
	const r = random(58);
	const start = Date.UTC(2026, 1, 1);
	const day = (t: number) => new Date(t).toISOString().slice(0, 10);
	return Array.from({ length: 60 }, (_, i) => {
		const issued = r.time(start, 90 * DAY, DAY);
		const net = cents(80 + r.small() * 6000);
		const vat = cents(net * 0.21);
		return {
			inv_no: `FV-2026-${String(412 + i).padStart(4, '0')}`,
			iss: day(issued),
			due: day(issued + 14 * DAY),
			st: r.pick(['P', 'P', 'S', 'O', 'D']),
			buy: accountingParty(r),
			net_total: net,
			vat,
			total: cents(net + vat),
			ccy: r.pick(['EUR', 'CZK'])
		};
	});
}

export const INVOICES_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Invoice export',
	type: 'array',
	items: {
		type: 'object',
		properties: {
			inv_no: { type: 'string', title: 'Invoice' },
			iss: { $ref: `${COMMON}/date`, title: 'Issued' },
			due: { $ref: `${COMMON}/date`, title: 'Due' },
			st: { $ref: `${COMMON}/documentStatus` },
			buy: { $ref: `${COMMON}/party`, title: 'Customer' },
			net_total: { $ref: `${COMMON}/amount`, title: 'Net' },
			vat: { $ref: `${COMMON}/amount`, title: 'VAT' },
			total: {
				$ref: `${COMMON}/amount`,
				title: 'Total',
				description: 'Net plus VAT'
			},
			ccy: { $ref: `${COMMON}/currency` }
		}
	}
};

/**
 * Generates a page of a shipping API's response. Its schema is one line pointing into the API's own
 * definitions, kept where an OpenAPI document keeps them, under `components/schemas`.
 */
export function shipmentPage() {
	const r = random(60);
	const start = Date.UTC(2026, 10, 2, 6);
	const place = () => ({
		cty: r.pick(CITIES),
		zip: String(r.int(10000, 79999))
	});
	return {
		data: Array.from({ length: 25 }, (_, i) => ({
			id: `shp_${(0x5a10 + i * 37).toString(16)}`,
			trk: `CZ${r.int(100000000, 999999999)}`,
			state: r.pick(['in_transit', 'delivered', 'label_created', 'exception']),
			from: place(),
			to: place(),
			kg: round(0.2 + r.small() * 24, 1),
			eta: new Date(r.time(start, 6 * DAY, 30 * MINUTE)).toISOString()
		})),
		page: {
			n: 1,
			of: 9,
			total: 213
		}
	};
}

/**
 * Generates a shop's payments, each paid by card, bank transfer or PayPal: one `method` field whose fields
 * depend on which. One was taken in cash, which the schema doesn't allow: PAY-5018, which the schema
 * page shows refused.
 */
export function paymentsByMethod() {
	const r = random(69);
	const { pick } = r;
	const start = Date.UTC(2026, 9, 1);
	const digits = (n: number) =>
		Array.from({ length: n }, () => r.int(0, 9)).join('');
	return Array.from({ length: 24 }, (_, i) => {
		const who = r.person();
		const methods = {
			card: () => ({
				type: 'card',
				brand: pick(['visa', 'mastercard', 'amex']),
				last4: digits(4),
				expiry: `${String(r.int(1, 12)).padStart(2, '0')}/${r.int(27, 31)}`,
				holder: who.name
			}),
			paypal: () => ({
				type: 'paypal',
				email: who.email,
				payerId: digits(10)
			}),
			bank: () => ({
				type: 'bank_transfer',
				iban: `CZ${digits(2)} 0800 ${digits(4)} ${digits(4)} ${digits(4)} ${digits(4)}`,
				reference: `2026${String(i + 1).padStart(4, '0')}`
			}),
			cash: () => ({ type: 'cash', receivedBy: 'Store Brno' })
		};
		const kind =
			i === 17
				? 'cash'
				: pick<keyof typeof methods>(['card', 'card', 'paypal', 'bank']);
		const method = methods[kind]();
		return {
			id: `PAY-${String(5001 + i)}`,
			order: `ORD-2026${String(301 + i).padStart(5, '0')}`,
			customer: who.name,
			amount: cents(12 + r.small() * 600),
			currency: 'EUR',
			paidAt: new Date(r.time(start, 20 * DAY, MINUTE)).toISOString(),
			method
		};
	});
}

export const PAYMENTS_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Payments',
	type: 'array',
	items: {
		type: 'object',
		required: ['id', 'amount', 'currency', 'method'],
		properties: {
			id: { type: 'string', title: 'Payment' },
			order: { type: 'string', title: 'Order' },
			customer: { type: 'string', title: 'Customer' },
			amount: {
				type: 'number',
				title: 'Amount',
				multipleOf: 0.01
			},
			currency: {
				type: 'string',
				enum: ['EUR', 'CZK'],
				title: 'Currency'
			},
			paidAt: {
				type: 'string',
				format: 'date-time',
				title: 'Paid'
			},
			method: {
				title: 'Paid by',
				description: 'How the customer paid: each way has its own fields',
				oneOf: [
					{ $ref: '#/$defs/card' },
					{ $ref: '#/$defs/bankTransfer' },
					{ $ref: '#/$defs/payPal' }
				]
			}
		}
	},
	$defs: {
		card: {
			title: 'Card',
			description: 'Charged to a payment card through the card gateway',
			type: 'object',
			required: ['type', 'brand', 'last4'],
			properties: {
				type: { const: 'card' },
				brand: {
					type: 'string',
					title: 'Brand',
					enum: ['visa', 'mastercard', 'amex'],
					'x-enumNames': ['Visa', 'Mastercard', 'American Express']
				},
				last4: {
					type: 'string',
					pattern: '^\\d{4}$',
					title: 'Last four digits'
				},
				expiry: { type: 'string', title: 'Expires' },
				holder: { type: 'string', title: 'Name on card' }
			}
		},
		bankTransfer: {
			title: 'Bank transfer',
			description:
				'Paid to the shop’s account; matched to the order by its reference',
			type: 'object',
			required: ['type', 'iban', 'reference'],
			properties: {
				type: { const: 'bank_transfer' },
				iban: { type: 'string', title: 'IBAN' },
				reference: {
					type: 'string',
					title: 'Variable symbol',
					description: 'The number the customer put on the transfer'
				}
			}
		},
		payPal: {
			title: 'PayPal',
			description: 'Paid from the customer’s PayPal account',
			type: 'object',
			required: ['type', 'email'],
			properties: {
				type: { const: 'paypal' },
				email: {
					type: 'string',
					format: 'email',
					title: 'PayPal account'
				},
				payerId: { type: 'string', title: 'Payer ID' }
			}
		}
	}
};

/**
 * Generates a webhook endpoint's recent deliveries, each carrying one event. Each event type has its own
 * fields under `data`, so the schema gives each type a branch; one event is of a type it doesn't know.
 */
export function webhookDeliveries() {
	const r = random(70);
	const { pick } = r;
	const start = Date.UTC(2026, 10, 3, 8);
	let at = start;
	const event = (type: string, i: number) => {
		const who = r.person();
		const order = `ORD-2026${String(700 + i).padStart(5, '0')}`;
		const kinds: Record<string, () => object> = {
			'order.paid': () => ({
				order,
				amount: cents(20 + r.small() * 500),
				currency: 'EUR'
			}),
			'order.shipped': () => ({
				order,
				carrier: pick(['Zásilkovna', 'PPL', 'DPD']),
				tracking: `Z${r.int(100000000, 999999999)}`
			}),
			'refund.created': () => ({
				order,
				amount: cents(5 + r.small() * 200),
				reason: pick(['damaged', 'not_as_described', 'late'])
			}),
			'customer.updated': () => ({
				customer: who.name,
				changed: pick([['email'], ['address', 'phone'], ['name']])
			})
		};
		const data = kinds[type]?.() ?? { order, cancelledBy: 'customer' };
		return {
			id: `evt_${(0x1f3a2b + i * 7919).toString(16)}`,
			type,
			created: new Date(at).toISOString(),
			data
		};
	};
	const types = [
		'order.paid',
		'order.shipped',
		'refund.created',
		'customer.updated'
	];
	const deliveries = Array.from({ length: 14 }, (_, i) => {
		at += r.int(2, 90) * MINUTE;
		const type = i === 9 ? 'order.cancelled' : pick(types);
		const failed = r.chance(0.15);
		return {
			delivery: `dlv_${String(88100 + i)}`,
			attempt: failed ? r.int(2, 4) : 1,
			response: failed ? pick([500, 502, 504]) : 200,
			tookMs: Math.round(40 + r.small() * 900),
			event: event(type, i)
		};
	});
	return {
		endpoint: 'https://shop.example.com/hooks/payments',
		active: true,
		sampleEvent: event('order.paid', 99),
		deliveries
	};
}

export const WEBHOOK_EVENT_DATA_ORDER = {
	order: { type: 'string', title: 'Order' }
};

export const WEBHOOK_SCHEMA = {
	$schema: 'https://json-schema.org/draft/2020-12/schema',
	title: 'Webhook deliveries',
	type: 'object',
	properties: {
		endpoint: {
			type: 'string',
			format: 'uri',
			title: 'Endpoint'
		},
		active: { type: 'boolean', title: 'Active' },
		sampleEvent: {
			$ref: '#/$defs/event',
			title: 'Sample event',
			description: 'What the shop sends when you press "Send test event"'
		},
		deliveries: {
			type: 'array',
			title: 'Deliveries',
			items: {
				type: 'object',
				required: ['delivery', 'response', 'event'],
				properties: {
					delivery: { type: 'string', title: 'Delivery' },
					attempt: {
						type: 'integer',
						minimum: 1,
						title: 'Attempt'
					},
					response: { type: 'integer', title: 'Response status' },
					tookMs: { type: 'integer', title: 'Took (ms)' },
					event: { $ref: '#/$defs/event' }
				}
			}
		}
	},
	$defs: {
		event: {
			title: 'Event',
			oneOf: [
				{ $ref: '#/$defs/orderPaid' },
				{ $ref: '#/$defs/orderShipped' },
				{ $ref: '#/$defs/refundCreated' },
				{ $ref: '#/$defs/customerUpdated' }
			]
		},
		envelope: {
			type: 'object',
			required: ['id', 'type', 'created', 'data'],
			properties: {
				id: { type: 'string', title: 'Event ID' },
				created: {
					type: 'string',
					format: 'date-time',
					title: 'Created'
				}
			}
		},
		orderPaid: {
			title: 'Order paid',
			description: 'The payment for an order went through',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'order.paid' },
				data: {
					type: 'object',
					required: ['order', 'amount'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						amount: { type: 'number', title: 'Amount' },
						currency: { type: 'string', title: 'Currency' }
					}
				}
			}
		},
		orderShipped: {
			title: 'Order shipped',
			description: 'The parcel left the warehouse',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'order.shipped' },
				data: {
					type: 'object',
					required: ['order', 'carrier'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						carrier: { type: 'string', title: 'Carrier' },
						tracking: { type: 'string', title: 'Tracking number' }
					}
				}
			}
		},
		refundCreated: {
			title: 'Refund created',
			description: 'Money is on its way back to the customer',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'refund.created' },
				data: {
					type: 'object',
					required: ['order', 'amount', 'reason'],
					properties: {
						...WEBHOOK_EVENT_DATA_ORDER,
						amount: { type: 'number', title: 'Refunded' },
						reason: {
							title: 'Reason',
							oneOf: [
								{ const: 'damaged', title: 'Arrived damaged' },
								{ const: 'not_as_described', title: 'Not as described' },
								{ const: 'late', title: 'Arrived late' }
							]
						}
					}
				}
			}
		},
		customerUpdated: {
			title: 'Customer updated',
			description: 'A customer changed their details',
			allOf: [{ $ref: '#/$defs/envelope' }],
			properties: {
				type: { const: 'customer.updated' },
				data: {
					type: 'object',
					required: ['customer', 'changed'],
					properties: {
						customer: { type: 'string', title: 'Customer' },
						changed: {
							type: 'array',
							title: 'Changed fields',
							items: { type: 'string' }
						}
					}
				}
			}
		}
	}
};

export const SHIPPING_API_SCHEMA = {
	$id: 'shipping-api.schema.json',
	title: 'Shipping API definitions',
	components: {
		schemas: {
			ShipmentPage: {
				type: 'object',
				properties: {
					data: {
						type: 'array',
						title: 'Shipments',
						items: { $ref: '#/components/schemas/Shipment' }
					},
					page: { $ref: '#/components/schemas/Page' }
				}
			},
			Shipment: {
				type: 'object',
				properties: {
					id: { type: 'string', title: 'Shipment' },
					trk: {
						type: 'string',
						title: 'Tracking number',
						description: 'The carrier’s, as printed on the label'
					},
					state: {
						type: 'string',
						title: 'State',
						enum: ['label_created', 'in_transit', 'delivered', 'exception'],
						'x-enumNames': [
							'Label created',
							'In transit',
							'Delivered',
							'Needs attention'
						]
					},
					from: { $ref: '#/components/schemas/Place', title: 'From' },
					to: { $ref: '#/components/schemas/Place', title: 'To' },
					kg: { type: 'number', title: 'Weight (kg)' },
					eta: {
						type: 'string',
						format: 'date-time',
						title: 'Expected',
						description: 'The carrier’s estimate; changes as the parcel moves'
					}
				}
			},
			Place: {
				type: 'object',
				properties: {
					cty: { type: 'string', title: 'City' },
					zip: { type: 'string', title: 'Postcode' }
				}
			},
			Page: {
				type: 'object',
				title: 'Page',
				properties: {
					n: { type: 'integer', title: 'Page' },
					of: { type: 'integer', title: 'Pages' },
					total: { type: 'integer', title: 'Shipments in all' }
				}
			}
		}
	}
};

/**
 * Generates an e-shop's order export as a spreadsheet would save it: a byte-order mark, quoted fields,
 * tags packed with semicolons, JSON in a metadata column, ZIP codes with leading zeros.
 */
export function shopExportCsv(): string {
	const r = random(42);
	const { pick } = r;
	const start = Date.UTC(2026, 6, 1);
	const header = [
		'Order',
		'Placed',
		'Customer',
		'Email',
		'Zip',
		'Total',
		'Currency',
		'Paid',
		'Tags',
		'Metadata'
	];
	const rows = Array.from({ length: 60 }, (_, i) => {
		const person = r.person();
		const source = pick(['newsletter', 'search', 'search', 'social', 'direct']);
		const meta = r.chance(0.7)
			? JSON.stringify({
					source,
					...(source === 'newsletter' && { campaign: 'summer-sale' }),
					device: pick(['mobile', 'mobile', 'desktop', 'tablet'])
				})
			: '';
		return [
			`#${1201 + i}`,
			new Date(r.time(start, 30 * DAY, MINUTE))
				.toISOString()
				.replace('.000', ''),
			person.name,
			person.email,
			pick(['02134', '10115', '75001', '60601', '01067', '00100']),
			String(cents(15 + r.small() * 400)),
			pick(['EUR', 'EUR', 'USD']),
			r.chance(0.9) ? 'true' : 'false',
			pick([
				'',
				'gift',
				'gift;priority',
				'wholesale',
				'priority',
				'repeat;vip'
			]),
			meta
		];
	});
	return `${String.fromCharCode(0xfeff)}${csv([header, ...rows])}`;
}

/**
 * Generates a bank statement as banks' CSV exports write one: the account's details as `name;value`
 * lines, a blank line, then the transactions, with decimal commas and day-first dates.
 */
export function bankStatementCsv(): string {
	const r = random(96);
	const { pick } = r;
	const day = (d: number) => `${String(d).padStart(2, '0')}.07.2026`;
	const money = (n: number) => n.toFixed(2).replace('.', ',');
	const kinds: [string, string, number, number][] = [
		['Card payment', 'Café Central', -3, -60],
		['Card payment', 'Grocery Market', -15, -140],
		['Incoming payment', 'Acme Consulting Ltd.', 900, 2400],
		['Outgoing payment', 'City Utilities', -40, -120],
		['Cash withdrawal', 'ATM Main Street', -50, -300]
	];
	const opening = 4218.35;
	let balance = opening;
	const rows = Array.from({ length: 18 }, (_, i) => {
		const [type, party, low, high] = pick(kinds);
		const amount = Math.round(r.between(low, high) * 100) / 100;
		balance += amount;
		return [
			day(1 + Math.floor((i * 30) / 18)),
			money(amount),
			party,
			type === 'Incoming payment' ? `Invoice 2026-${100 + i}` : '',
			type
		];
	});
	const details = [
		['account', '2900123456/2010'],
		['iban', 'CZ0720100000002900123456'],
		['currency', 'EUR'],
		['openingBalance', money(opening)],
		['closingBalance', money(balance)],
		['periodStart', day(1)],
		['periodEnd', day(31)]
	];
	const line = (cells: string[]) => cells.join(';');
	return [
		...details.map(line),
		'',
		line(['Date', 'Amount', 'Counterparty', 'Message', 'Type']),
		...rows.map(line),
		''
	].join('\n');
}

/**
 * Writes a morning of an API's request timings as a monitoring tool exports them. Times have a long
 * tail, as real ones do: most requests are quick, a few wait on a cold cache or a slow query, so the
 * mean sits well above the median and p99 far above both. A request that timed out has no duration.
 */
export function requestTimingsCsv(): string {
	const r = random(4127);
	const endpoints: [string, string, number, number][] = [
		// method, path, median ms, how widely it varies
		['GET', '/api/products', 38, 0.35],
		['GET', '/api/search', 160, 0.55],
		['GET', '/api/cart', 55, 0.3],
		['POST', '/api/orders', 240, 0.4],
		['GET', '/api/recommendations', 310, 0.6]
	];
	const start = Date.UTC(2026, 10, 24, 8);
	const rows = logTimes(r, 1200, start).map((t) => {
		const [method, path, median, sigma] = r.pick(endpoints);
		const slow = r.chance(0.02) ? r.between(6, 15) : 1;
		const ms = round(median * Math.exp(sigma * r.normal()) * slow, 1);
		const timedOut = r.chance(0.006);
		const failed = r.chance(0.01);
		let status = failed ? 500 : 200;
		if (timedOut) status = 504;
		return [
			new Date(t).toISOString(),
			method,
			path,
			status,
			timedOut ? '' : ms,
			timedOut ? '' : Math.round(r.between(0.4, 1.6) * median * 60)
		];
	});
	return csv([
		['time', 'method', 'endpoint', 'status', 'duration_ms', 'response_bytes'],
		...rows
	]);
}

/** Generates a Node service logging with pino: one JSON object per line. */
export function jsonLinesLog(): string {
	const r = random(43);
	const { pick } = r;
	const times = logTimes(r, 160, Date.UTC(2026, 9, 27, 8));
	const routes = [
		'/api/orders',
		'/api/orders',
		'/api/cart',
		'/api/login',
		'/api/pay',
		'/health'
	];
	const lines = times.map((time, i) => {
		const url = pick(routes);
		const slow = r.chance(0.06);
		const failed = url === '/api/pay' && r.chance(0.35);
		const ms = Math.round((slow ? 900 : 20) + r.small() * 400);
		const base = {
			time,
			pid: 4711,
			hostname: 'api-7c9f',
			reqId: `req-${(1000 + i).toString(36)}`
		};
		if (failed)
			return {
				level: 50,
				...base,
				msg: 'payment provider timed out',
				url,
				responseTime: ms + 3000,
				err: { type: 'TimeoutError', message: 'upstream timeout after 3000 ms' }
			};
		if (slow)
			return {
				level: 40,
				...base,
				msg: 'slow request',
				url,
				responseTime: ms
			};
		return {
			level: 30,
			...base,
			msg: 'request completed',
			url,
			method: url === '/api/pay' || url === '/api/login' ? 'POST' : 'GET',
			statusCode: 200,
			responseTime: ms
		};
	});
	return `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`;
}

/** Generates an Nginx access log in the Combined Log Format. */
export function accessLog(): string {
	const r = random(44);
	const { pick } = r;
	const times = logTimes(r, 220, Date.UTC(2026, 9, 27, 8));
	const pages: [string, string, number][] = [
		['GET', '/', 5120],
		['GET', '/products', 18233],
		['GET', '/products/42', 9811],
		['GET', '/static/app.js', 152331],
		['GET', '/static/app.css', 23110],
		['POST', '/api/cart', 312],
		['GET', '/favicon.ico', 1150]
	];
	const agents = [
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36',
		'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
		'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
		'curl/8.9.1'
	];
	const ips = [
		'203.0.113.7',
		'198.51.100.23',
		'192.0.2.144',
		'203.0.113.92',
		'198.51.100.5'
	];
	const lines = times.map((t) => {
		const [method, path, size] = pick(pages);
		const missing = r.chance(0.05);
		const broken = !missing && r.chance(0.02);
		let status = method === 'POST' ? 201 : 200;
		let bytes = 153;
		if (missing) status = 404;
		else if (broken) [status, bytes] = [502, 157];
		else bytes = Math.round(size * r.between(0.9, 1.1));
		const referrer = path.startsWith('/static')
			? 'https://shop.example.com/'
			: '-';
		return `${pick(ips)} - - [${clfTime(t)}] "${method} ${missing ? '/old-sale' : path} HTTP/1.1" ${status} ${bytes} "${referrer}" "${pick(agents)}"`;
	});
	return `${lines.join('\n')}\n`;
}

/** Writes `ms` as ISO 8601 on the clock of `zone`, with that clock's offset: `2026-10-12T03:05:00+02:00`. */
function isoInZone(ms: number, zone: string): string {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-US', {
			timeZone: zone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23',
			timeZoneName: 'longOffset'
		})
			.formatToParts(ms)
			.map((p) => [p.type, p.value])
	);
	const offset = parts.timeZoneName.replace('GMT', '') || '+00:00';
	return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

/**
 * Generates four weeks of a service's errors and warnings from two hosts, one in Prague and one in
 * New York, each writing its own clock's offset; both change to winter time in between. Requests
 * fail through the working day, a nightly export times out around 3 a.m. on each host's clock, and
 * Monday's deploy leaves a cold cache: a weekday × hour heatmap shows all three.
 */
export function errorLog(): string {
	const r = random(47);
	const { pick } = r;
	const start = Date.UTC(2026, 9, 12);
	const hosts = [
		{ hostname: 'api-eu-1', zone: 'Europe/Prague' },
		{ hostname: 'api-us-1', zone: 'America/New_York' }
	];
	/** Reads the weekday (1 Monday … 7 Sunday) and hour on a host's clock. */
	const clock = (ms: number, zone: string) => {
		const iso = isoInZone(ms, zone);
		const weekday = new Date(`${iso.slice(0, 10)}T00:00:00Z`).getUTCDay() || 7;
		return { weekday, hour: Number(iso.slice(11, 13)) };
	};
	type Event = { time: number; host: (typeof hosts)[number]; kind: string };
	const events: Event[] = [];
	// Request errors follow the traffic: busy through the working day, quiet at night and at weekends.
	while (events.length < 420) {
		const time = r.time(start, 28 * DAY, MINUTE);
		const host = pick(hosts);
		const { weekday, hour } = clock(time, host.zone);
		const working = weekday <= 5 && hour >= 9 && hour < 17;
		const awake = hour >= 7 && hour < 22;
		let odds = awake ? 0.25 : 0.04;
		if (working) odds = 1;
		if (r() < odds)
			events.push({ time, host, kind: pick(['slow', 'pay', 'slow', 'login']) });
	}
	for (let day = 0; day < 28; day++)
		for (const host of hosts) {
			const date = start + day * DAY;
			/** Finds the moment of that UTC day's that reads `hour` o'clock on the host's clock. */
			const at = (hour: number, weekday?: number) =>
				Array.from({ length: 24 }, (_, h) => date + h * HOUR).find((ms) => {
					const c = clock(ms, host.zone);
					return (
						c.hour === hour && (weekday === undefined || c.weekday === weekday)
					);
				});
			// The nightly export, at 03:00 on each host's clock.
			const three = at(3);
			if (three !== undefined)
				for (let i = r.int(1, 3); i > 0; i--)
					events.push({
						time: three + r.int(0, 50) * MINUTE,
						host,
						kind: 'export'
					});
			// Monday's deploy, at 09:00: a cold cache for the next hour.
			const monday9 = at(9, 1);
			if (monday9 !== undefined)
				for (let i = r.int(2, 4); i > 0; i--)
					events.push({
						time: monday9 + r.int(0, 59) * MINUTE,
						host,
						kind: 'cache'
					});
		}
	events.sort((a, b) => a.time - b.time);
	const lines = events.map((e, i) => {
		const base = {
			time: isoInZone(e.time + r.int(0, 59) * 1000, e.host.zone),
			hostname: e.host.hostname,
			reqId: `req-${(5000 + i).toString(36)}`
		};
		switch (e.kind) {
			case 'export':
				return {
					level: 50,
					...base,
					msg: 'nightly export timed out',
					url: '/jobs/export',
					err: {
						type: 'TimeoutError',
						message: 'warehouse query ran past 600 s'
					}
				};
			case 'cache':
				return {
					level: 40,
					...base,
					msg: 'slow request',
					url: pick(['/api/orders', '/api/cart']),
					responseTime: r.int(1200, 4800)
				};
			case 'pay':
				return {
					level: 50,
					...base,
					msg: 'payment provider timed out',
					url: '/api/pay',
					responseTime: r.int(3000, 3400),
					err: {
						type: 'TimeoutError',
						message: 'upstream timeout after 3000 ms'
					}
				};
			case 'login':
				return {
					level: 40,
					...base,
					msg: 'login refused',
					url: '/api/login',
					statusCode: 401
				};
			default:
				return {
					level: 40,
					...base,
					msg: 'slow request',
					url: pick(['/api/orders', '/api/cart', '/api/orders']),
					responseTime: r.int(900, 2000)
				};
		}
	});
	return `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`;
}

/** Generates a Linux server's syslog (RFC 3164): logins, cron, the kernel, services restarting. */
export function syslogLog(): string {
	const r = random(45);
	const { pick } = r;
	const times = logTimes(r, 90, Date.UTC(2026, 9, 27, 8));
	const events: (() => string)[] = [
		() =>
			`sshd[${r.int(2000, 2899)}]: Accepted publickey for deploy from 203.0.113.7 port ${r.int(40000, 59999)} ssh2`,
		() =>
			`sshd[${r.int(2000, 2899)}]: Failed password for invalid user admin from 192.0.2.66 port ${r.int(40000, 59999)} ssh2`,
		() => `CRON[${r.int(3000, 3899)}]: (root) CMD (/usr/local/bin/backup.sh)`,
		() => `systemd[1]: Started Session ${r.int(100, 499)} of User deploy.`,
		() =>
			`kernel: [${r.between(10000, 100000).toFixed(6)}] TCP: request_sock_TCP: Possible SYN flooding on port 443.`,
		() =>
			'systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL',
		() =>
			'systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.'
	];
	return `${times.map((t) => `${syslogTime(t)} web1 ${pick(events)()}`).join('\n')}\n`;
}

/** Generates a Spring service's Logback log: thread, logger, and a stack trace under each error. */
export function javaLog(): string {
	const r = random(46);
	const times = logTimes(r, 70, Date.UTC(2026, 9, 27, 8));
	const lines: string[] = [];
	times.forEach((t, i) => {
		const thread = `http-nio-8080-exec-${r.int(1, 8)}`;
		const roll = r();
		if (i === 0) {
			lines.push(
				`${logbackTime(t)} INFO  [main] c.e.shop.ShopApplication - Started ShopApplication in 4.82 seconds`
			);
		} else if (roll < 0.08) {
			lines.push(
				`${logbackTime(t)} ERROR [${thread}] c.e.shop.pay.PaymentService - Charge failed for order ${880000 + i}`,
				'java.lang.IllegalStateException: card declined: insufficient funds',
				'\tat c.e.shop.pay.PaymentService.charge(PaymentService.java:118)',
				'\tat c.e.shop.pay.PaymentController.pay(PaymentController.java:54)',
				'\tat org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)'
			);
		} else if (roll < 0.2) {
			lines.push(
				`${logbackTime(t)} WARN  [${thread}] c.e.shop.stock.StockClient - Stock service slow: ${r.int(800, 2799)} ms`
			);
		} else if (roll < 0.35) {
			lines.push(
				`${logbackTime(t)} DEBUG [${thread}] c.e.shop.cart.CartService - Cart ${r.int(0, 89999)} has ${r.int(1, 6)} items`
			);
		} else {
			lines.push(
				`${logbackTime(t)} INFO  [${thread}] c.e.shop.order.OrderController - Order ${880000 + i} placed`
			);
		}
	});
	return `${lines.join('\n')}\n`;
}

/** Generates a Go service logging with slog's text handler: logfmt. */
export function logfmtLog(): string {
	const r = random(47);
	const { pick } = r;
	const times = logTimes(r, 120, Date.UTC(2026, 9, 27, 8));
	const lines = times.map((t) => {
		const route = pick([
			'/v1/quotes',
			'/v1/quotes',
			'/v1/rates',
			'/v1/convert'
		]);
		const failed = r.chance(0.07);
		let level = 'ERROR';
		if (!failed) level = r.chance(0.1) ? 'WARN' : 'INFO';
		return logfmt([
			['time', new Date(t).toISOString()],
			['level', level],
			['msg', failed ? 'upstream rates feed unavailable' : 'request handled'],
			['method', 'GET'],
			['path', route],
			['status', failed ? 503 : 200],
			['duration', `${Math.round(4 + r.small() * 300)}ms`],
			['user_id', `u_${r.int(1000, 9999)}`]
		]);
	});
	return `${lines.join('\n')}\n`;
}

/**
 * Generates a shop's price list exported in September and October: prices move, stock changes, two
 * products are discontinued, three are new, the rows come out in another order, and October
 * adds a discount column.
 */
export function priceLists(): { september: string; october: string } {
	const r = random(48);
	const products: [string, string, string, number][] = [
		['LMP-100', 'Desk lamp', 'Lighting', 49.9],
		['LMP-120', 'Floor lamp', 'Lighting', 129],
		['LMP-140', 'Wall light', 'Lighting', 79.5],
		['CHR-200', 'Office chair', 'Seating', 249],
		['CHR-210', 'Stool', 'Seating', 59],
		['CHR-220', 'Armchair', 'Seating', 399],
		['DSK-300', 'Standing desk', 'Desks', 549],
		['DSK-310', 'Writing desk', 'Desks', 289],
		['DSK-320', 'Corner desk', 'Desks', 369],
		['SHF-400', 'Bookshelf', 'Storage', 159],
		['SHF-410', 'Wall shelf', 'Storage', 39.9],
		['SHF-420', 'Filing cabinet', 'Storage', 219],
		['SHF-430', 'Storage box set', 'Storage', 24.9],
		['ACC-500', 'Monitor arm', 'Accessories', 119],
		['ACC-510', 'Cable tray', 'Accessories', 29.9],
		['ACC-520', 'Desk mat', 'Accessories', 34.5],
		['ACC-530', 'Footrest', 'Accessories', 44],
		['ACC-540', 'Laptop stand', 'Accessories', 54.9]
	];
	const stock = new Map(products.map(([sku]) => [sku, r.int(0, 59)]));
	const september = csv([
		['sku', 'name', 'category', 'price', 'stock'],
		...products.map(([sku, name, category, price]) => [
			sku,
			name,
			category,
			price,
			stock.get(sku)!
		])
	]);
	const discontinued = new Set(['CHR-220', 'SHF-430']);
	const repriced: Record<string, number> = {
		'LMP-100': 44.9,
		'CHR-200': 269,
		'DSK-300': 499,
		'ACC-510': 32.9
	};
	const october = [
		...products.filter(([sku]) => !discontinued.has(sku)),
		['LMP-150', 'Reading lamp', 'Lighting', 69],
		['DSK-330', 'Kids desk', 'Desks', 199],
		['ACC-550', 'Headphone hook', 'Accessories', 14.9]
	] as [string, string, string, number][];
	// Sorted by category, then name: the September file was by SKU.
	october.sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]));
	return {
		september,
		october: csv([
			['sku', 'name', 'category', 'price', 'stock', 'discount'],
			...october.map(([sku, name, category, price]) => [
				sku,
				name,
				category,
				repriced[sku] ?? price,
				// Most stock stays put; some sells, some arrives.
				r.chance(0.7) ? (stock.get(sku) ?? 20) : r.int(0, 59),
				repriced[sku] && repriced[sku] < price ? 'autumn sale' : ''
			])
		])
	};
}

export const SALES_OPTIONS = {
	revenue: {
		format: 'money',
		currency: 'EUR',
		aggregate: 'sum'
	},
	units: { aggregate: 'sum' }
};

export const PRODUCTS: [string, string, number][] = [
	['WH-1001', 'Wireless Headphones', 149.99],
	['CF-2001', 'Organic Coffee Beans', 24.99],
	['RS-3001', 'Running Shoes', 129],
	['WB-4001', 'Water Bottle', 34.99],
	['MK-7001', 'Mechanical Keyboard', 159.99],
	['DL-1002', 'Desk Lamp', 49.99]
];

/** Orders whose cells hold objects, arrays of objects, and objects containing arrays. */
export function nestedOrders(count: number) {
	const r = random(11);
	const { pick } = r;
	const start = Date.UTC(2026, 3, 1);
	return Array.from({ length: count }, (_, i) => {
		const person = r.person();
		const currency = pick(['EUR', 'USD']);
		const lineItems = Array.from({ length: r.int(1, 4) }, () => {
			const [sku, name, price] = pick(PRODUCTS);
			const quantity = r.int(1, 3);
			return {
				sku,
				name,
				quantity,
				unitPrice: price,
				total: cents(price * quantity)
			};
		});
		const placed = r.time(start, 150 * DAY);
		const status = pick(['paid', 'shipped', 'delivered', 'refunded']);
		const history = ['pending', 'paid', 'shipped', 'delivered']
			.slice(0, r.int(2, 4))
			.map((s, j) => ({
				status: s,
				at: new Date(placed + j * 36 * HOUR).toISOString()
			}));
		return {
			orderNumber: `ORD-${String(5000 + i)}`,
			placedAt: new Date(placed).toISOString(),
			status,
			customer: {
				id: r.int(7000, 7899),
				name: person.name,
				email: person.email,
				tier: pick(['bronze', 'silver', 'gold']),
				address: {
					street: `${r.int(1, 90)} Main St`,
					city: pick(CITIES),
					country: pick(['CZ', 'AT', 'DE', 'PL'])
				}
			},
			lineItems,
			payment: {
				method: pick(['card', 'bank transfer', 'paypal']),
				status: status === 'refunded' ? 'refunded' : 'captured',
				currency,
				amount: cents(lineItems.reduce((n, li) => n + li.total, 0)),
				card: {
					brand: pick(['visa', 'mastercard']),
					last4: String(r.int(1000, 9999))
				}
			},
			history,
			notes: r.chance(0.4)
				? ['Leave at the door', 'Gift wrap'].slice(0, r.int(1, 2))
				: []
		};
	});
}

export const deep = (n: number): unknown =>
	n === 0 ? { bottom: true } : { level: n, next: deep(n - 1) };

/** Writes what a JS value can't hold by hand; the last two properties are long, so laid out from values. */
export const problemText = `{
	"tweetId": 1849263751093846017,
	"balanceCents": 92233720368547758070,
	"almostMax": 9007199254740993,
	"__proto__": { "polluted": true },
	"duplicate": "first",
	"duplicate": "second wins",
	"emptyString": "",
	"whitespace": "   ",
	"longText": "${'All work and no play makes Jack a dull boy. '.repeat(40).trim()}",
	"unicode": { "名前": "テスト", "emoji 🎉": "✓ done", "rtl": "مرحبا بالعالم", "zalgo": "Z̷̢a̶l̸g̵o" },
	"numbers": { "negativeZero": -0, "tiny": 1e-12, "huge": 1.7976931348623157e308, "amount": -42.5 },
	"notReallyJson": "{this is not json}",
	"jsonString": "[{\\"a\\":1},{\\"a\\":2}]",
	"mixedTable": [{ "a": 1 }, { "a": "one" }, { "a": null }, { "a": [1, 2] }, { "b": true }],
${layOutJson({
	deep: deep(60),
	wide: Object.fromEntries(
		Array.from({ length: 1000 }, (_, i) => [`field${i}`, i * 3])
	)
}).slice(2, -2)}
}
`;

export const b64url = (o: unknown) =>
	Buffer.from(JSON.stringify(o)).toString('base64url');

/** Generates a product page's schema.org block: `<script type="application/ld+json">` as SEO plugins write it. */
export function pageStructuredData() {
	const site = 'https://shop.example.com/';
	const page = `${site}kettles/stillwater-1-7l/`;
	const ref = (id: string) => ({ '@id': id });
	const reviewers = [
		['Ann Novak', 5, 'Boils fast and stays quiet.'],
		['Bob Smith', 4, 'Good kettle, the lid is a bit stiff.'],
		['Eva Horvat', 5, 'Third one we bought, for the office.']
	] as const;
	return {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': `${site}#organization`,
				name: 'Stillwater Home',
				url: site,
				logo: {
					'@type': 'ImageObject',
					'@id': `${site}#logo`,
					url: `${site}static/logo.png`,
					width: 512,
					height: 512
				},
				sameAs: [
					'https://www.facebook.com/stillwaterhome',
					'https://www.instagram.com/stillwaterhome'
				]
			},
			{
				'@type': 'WebSite',
				'@id': `${site}#website`,
				url: site,
				name: 'Stillwater Home',
				publisher: ref(`${site}#organization`),
				inLanguage: 'en-US'
			},
			{
				'@type': 'WebPage',
				'@id': page,
				url: page,
				name: 'Stillwater electric kettle 1.7 l',
				isPartOf: ref(`${site}#website`),
				breadcrumb: ref(`${page}#breadcrumb`),
				mainEntity: ref(`${page}#product`),
				datePublished: '2025-03-02T09:14:00+00:00',
				dateModified: '2026-10-21T16:40:12+00:00'
			},
			{
				'@type': 'BreadcrumbList',
				'@id': `${page}#breadcrumb`,
				itemListElement: [
					['Home', site],
					['Kettles', `${site}kettles/`],
					['Stillwater electric kettle 1.7 l', page]
				].map(([name, item], i) => ({
					'@type': 'ListItem',
					position: i + 1,
					name,
					item
				}))
			},
			{
				'@type': 'Product',
				'@id': `${page}#product`,
				name: 'Stillwater electric kettle 1.7 l',
				sku: 'SW-KT-170',
				gtin13: '8590000123457',
				brand: ref(`${site}#organization`),
				image: [`${site}static/kettles/sw-170-front.jpg`],
				offers: {
					'@type': 'Offer',
					price: '49.90',
					priceCurrency: 'USD',
					availability: 'https://schema.org/InStock',
					itemCondition: 'https://schema.org/NewCondition',
					seller: ref(`${site}#organization`),
					shippingDetails: {
						'@type': 'OfferShippingDetails',
						deliveryTime: {
							'@type': 'ShippingDeliveryTime',
							handlingTime: {
								'@type': 'QuantitativeValue',
								minValue: 0,
								maxValue: 1,
								unitCode: 'DAY'
							}
						}
					}
				},
				aggregateRating: {
					'@type': 'AggregateRating',
					ratingValue: '4.7',
					reviewCount: reviewers.length
				},
				review: reviewers.map(([name, rating, body]) => ({
					'@type': 'Review',
					author: { '@type': 'Person', name },
					reviewRating: { '@type': 'Rating', ratingValue: rating },
					reviewBody: body
				}))
			}
		]
	};
}

/** Generates a shop search the way a GraphQL storefront API answers it. */
export function graphqlShop() {
	const r = random(21);
	const products = [
		'linen-tote-bag',
		'canvas-backpack',
		'waxed-cotton-wallet',
		'wool-beanie',
		'denim-apron',
		'leather-keyring'
	];
	const collections = ['Bags', 'Gifts', 'New in', 'Sale'];
	return {
		data: {
			search: {
				totalCount: 42,
				pageInfo: { hasNextPage: true, endCursor: 'eyJsYXN0IjoxMH0=' },
				nodes: products.map((handle, i) => ({
					__typename: 'Product',
					id: `gid://shopify/Product/${7421006350130 - i * 9876543}`,
					handle,
					title: handle
						.split('-')
						.map((w) => w[0].toUpperCase() + w.slice(1))
						.join(' '),
					priceRange: {
						minVariantPrice: {
							__typename: 'MoneyV2',
							amount: cents(r.between(19, 49)).toFixed(2),
							currencyCode: 'EUR'
						}
					},
					collections: {
						nodes: collections
							.filter((_, j) => (i + j) % 2 === 0)
							.map((title, j) => ({
								__typename: 'Collection',
								id: `gid://shopify/Collection/${400 + j}`,
								title
							}))
					},
					variants: {
						pageInfo: { hasNextPage: false },
						edges: ['Black', 'Navy'].map((color, j) => ({
							cursor: b64url({ i, j }),
							node: {
								__typename: 'ProductVariant',
								id: `gid://shopify/ProductVariant/${50000 + i * 10 + j}`,
								title: color,
								availableForSale: r.chance(0.8),
								price: {
									__typename: 'MoneyV2',
									amount: (24 + j * 5).toFixed(2),
									currencyCode: 'EUR'
								}
							}
						}))
					}
				}))
			}
		},
		extensions: {
			context: { country: 'SK', language: 'EN' },
			cost: { requestedQueryCost: 26 }
		}
	};
}

/**
 * Generates an access token as an identity server issues one, made up: its signature signs nothing, and it
 * has expired.
 */
export function accessToken() {
	const issued = Date.UTC(2026, 9, 17, 0, 0) / 1000;
	return [
		b64url({ alg: 'RS256', typ: 'JWT', kid: 'shop-2026' }),
		b64url({
			iss: 'https://login.example.com/realms/shop',
			sub: 'c9f1e2',
			aud: ['orders-api', 'account'],
			exp: issued + 3600,
			nbf: issued,
			iat: issued,
			jti: '7f1d2c1e-0000-4000-8000-000000000001',
			azp: 'shop-web',
			scope: 'openid email profile',
			name: 'Ann Novák',
			email: 'ann@example.com',
			email_verified: true,
			realm_access: { roles: ['customer', 'warehouse-manager'] },
			resource_access: {
				'orders-api': { roles: ['orders:read', 'orders:write'] },
				account: { roles: ['view-profile'] }
			}
		}),
		'c2lnbmF0dXJlLW5vdC1jaGVja2Vk'
	].join('.');
}

/** Generates strings that hold something else: a token, base64 JSON, images, CSS, SQL, HTML. */
export function stringsWithContent() {
	const token = [
		b64url({
			alg: 'RS256',
			typ: 'JWT',
			kid: 'shop-2026'
		}),
		b64url({
			sub: 'c9f1e2',
			name: 'Ann Novák',
			email: 'ann@example.com',
			iat: 1792195200,
			exp: 1792198800,
			scope: 'openid email profile',
			realm_access: { roles: ['customer'] }
		}),
		'c2lnbmF0dXJlLW5vdC1jaGVja2Vk'
	].join('.');
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" rx="8" fill="#3987e5"/><text x="60" y="38" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">logo</text></svg>';
	// Holds a 2×2 red PNG, as bare base64 with no data: prefix.
	const png =
		'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DwHwyBNAMDAwMAQ+ID/TbTWNsAAAAASUVORK5CYII=';
	return {
		session: {
			accessToken: token,
			tokenType: 'Bearer',
			expiresIn: 300,
			state: Buffer.from(
				JSON.stringify({ returnTo: '/orders', nonce: 'x1y2' })
			).toString('base64')
		},
		branding: {
			logo: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
			favicon: png,
			themeCss:
				'.hs-button{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;margin:0;cursor:pointer;display:inline-block;font-weight:700;line-height:12px;text-align:center;background-color:#ff7a59;border-color:#ff7a59;color:#fff;border-radius:3px;padding:12px 24px}.hs-button:hover,.hs-button:focus{background-color:#ff8f73}@media (max-width:400px){.hs-form-field{width:100%}}'
		},
		report: {
			query:
				"SELECT o.id, o.total, c.email FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.created_at >= '2026-01-01' AND c.country = 'SK' ORDER BY o.total DESC LIMIT 50",
			emailTemplate:
				'<div class="mail"><h1>Your order shipped</h1><p>Hi {name}, your order <strong>{orderNumber}</strong> is on its way.</p><a href="{trackingUrl}">Track it</a></div>'
		},
		product: {
			id: 'gid://shopify/Product/7421006350130',
			price: { amount: '24.90', currencyCode: 'EUR' }
		}
	};
}

/** Generates numbers that are really dates, durations, sizes and IDs; and gains with losses. */
export function numbersInDisguise() {
	const start = Date.UTC(2026, 9, 19, 9, 0);
	return {
		meetingDurationMillis: 1_200_000,
		availabilities: Array.from({ length: 8 }, (_, i) => ({
			startMillisUTC: start + i * 1_800_000,
			endMillisUTC: start + i * 1_800_000 + 1_200_000
		})),
		slotSizes: [
			[320, 50],
			[300, 250],
			[336, 280],
			[728, 90],
			[970, 250],
			[300, 600]
		],
		user: {
			email: 'de@example.com',
			roleIds: [6],
			hasAvatar: false
		},
		cities: [
			['Prague', 1200, 10],
			['Brno', -340, 40],
			['Vienna', 80, 25],
			['Berlin', -1500, 5],
			['Oslo', 0, 60],
			['Lisbon', 640, 33],
			['Warsaw', 2300, 18]
		].map(([city, profit, visits]) => ({
			city,
			profit,
			visits
		}))
	};
}

/** Generates units sold per product and month over two years: a row per product, a column per month. */
export function monthlyUnits() {
	const r = random(33);
	return PRODUCTS.map(([sku, name]) => {
		const row: Record<string, unknown> = { sku, name };
		let total = 0;
		for (let m = 0; m < 24; m++) {
			const month = new Date(Date.UTC(2025, m, 1)).toISOString().slice(0, 7);
			total += row[month] = Math.round(r.between(40, 200));
		}
		row.total = total;
		return row;
	});
}

/** Maps the rows of the wide export that repeat an earlier order, by row index. */
export const REPEATED_ORDERS: Record<number, number> = { 40: 10007, 90: 10063 };

/** Generates a BI-style export: 120 columns, and a few order IDs that appear twice. */
export function wideExport() {
	const r = random(25);
	return Array.from({ length: 150 }, (_, i) => {
		// Rows 40 and 90 repeat earlier orders: the kind of thing the ID filter's
		// "duplicates only" finds.
		const order = REPEATED_ORDERS[i] ?? 10000 + i;
		const row: Record<string, unknown> = {
			orderId: order,
			region: ['EU', 'US', 'APAC'][i % 3],
			createdAt: new Date(Date.UTC(2026, 0, 1 + (i % 280))).toISOString()
		};
		for (let c = 1; c <= 117; c++)
			row[`metric_${String(c).padStart(3, '0')}`] = cents(r() * 100);
		return row;
	});
}

/** Generates an address book where a few old entries still have a fax: rarer than 1 in 20, so it starts hidden. */
export function contacts() {
	const r = random(62);
	const COMPANIES = [
		'Novak Logistics',
		'Berg & Silva',
		'Horvat Print',
		'Kowalski Tools',
		'Svoboda Legal'
	];
	return Array.from({ length: 200 }, (_, i) => {
		const p = r.person();
		const phone = `+420 ${r.int(600, 799)} ${r.int(100, 999)} ${r.int(100, 999)}`;
		return {
			id: i + 1,
			name: p.name,
			email: p.email,
			phone,
			company: r.pick(COMPANIES),
			city: r.pick(CITIES),
			...(r.chance(1 / 40) && {
				fax: `+420 ${r.int(200, 599)} ${r.int(100, 999)} ${r.int(100, 999)}`
			})
		};
	});
}

/**
 * Generates customers from a CRM's API whose phone is empty three ways: never asked (no field), cleared
 * by support (`null`), left blank on a form (`""`).
 */
export function customersWithPhones() {
	const r = random(63);
	const start = Date.UTC(2025, 0, 1);
	return Array.from({ length: 80 }, (_, i) => {
		const p = r.person();
		const phone = r.weighted<string | null | undefined>([
			[`+420 ${r.int(600, 799)} ${r.int(100, 999)} ${r.int(100, 999)}`, 14],
			[undefined, 2],
			[null, 3],
			['', 2]
		]);
		return {
			id: `C-${1000 + i}`,
			name: p.name,
			email: p.email,
			...(phone !== undefined && { phone }),
			city: r.pick(CITIES),
			signedUp: new Date(r.time(start, 600 * DAY, DAY))
				.toISOString()
				.slice(0, 10)
		};
	});
}

/**
 * Generates ten levels of tables inside tables: company → departments → projects → epics → sprints →
 * tasks → subtasks → commits → changed files → line diffs. Every level has a few rows, so
 * opening one row of the first table opens a table, which opens a table, all the way down.
 */
export function deepNesting() {
	const r = random(49);
	const { pick } = r;
	const start = Date.UTC(2026, 0, 5);
	const sha = () =>
		Array.from({ length: 40 }, () => r.int(0, 15).toString(16)).join('');
	const VERBS = ['Add', 'Fix', 'Remove', 'Rename', 'Speed up', 'Test'];
	const THINGS = [
		'checkout total',
		'login redirect',
		'invoice export',
		'search filters',
		'cart badge',
		'address form'
	];
	const PATHS = [
		'src/cart/total.ts',
		'src/auth/session.ts',
		'src/invoices/export.ts',
		'src/search/filters.svelte',
		'src/ui/Badge.svelte',
		'src/forms/address.ts'
	];
	const CODE = [
		'const total = items.reduce((sum, i) => sum + i.price, 0);',
		'if (!session) return redirect(302, "/login");',
		'export const rows = invoices.map(toRow);',
		'let query = $state("");',
		'return count > 99 ? "99+" : String(count);',
		'zip = zip.trim().toUpperCase();'
	];
	const title = () => `${pick(VERBS)} ${pick(THINGS)}`;
	const lineDiffs = () =>
		Array.from({ length: r.int(2, 4) }, () => ({
			line: r.int(1, 240),
			op: pick(['+', '-', ' ']),
			text: pick(CODE)
		}));
	const changedFiles = () =>
		Array.from({ length: r.int(1, 2) }, () => {
			const lines = lineDiffs();
			return {
				path: pick(PATHS),
				additions: lines.filter((l) => l.op === '+').length,
				deletions: lines.filter((l) => l.op === '-').length,
				lines
			};
		});
	const commits = (at: number) =>
		Array.from({ length: r.int(1, 3) }, (_, i) => ({
			sha: sha(),
			author: r.person().email,
			committedAt: new Date(
				at + i * HOUR + r.int(0, 50) * MINUTE
			).toISOString(),
			message: title(),
			files: changedFiles()
		}));
	let taskNo = 100;
	const subtasks = (key: string, at: number) =>
		Array.from({ length: r.int(1, 2) }, (_, i) => ({
			key: `${key}-${i + 1}`,
			title: title(),
			done: r.chance(0.6),
			commits: commits(at + i * DAY)
		}));
	const tasks = (project: string, at: number) =>
		Array.from({ length: r.int(2, 3) }, () => {
			const key = `${project}-${++taskNo}`;
			return {
				key,
				title: title(),
				assignee: r.person().name,
				points: pick([1, 2, 3, 5, 8, 13]),
				status: pick(['done', 'in review', 'in progress', 'todo']),
				subtasks: subtasks(key, at + r.int(0, 8) * DAY)
			};
		});
	const sprints = (project: string, at: number) =>
		Array.from({ length: 2 }, (_, i) => {
			const from = at + i * 14 * DAY;
			return {
				name: `Sprint ${i + 1}`,
				from: new Date(from).toISOString().slice(0, 10),
				to: new Date(from + 13 * DAY).toISOString().slice(0, 10),
				goal: `Ship ${pick(THINGS)}`,
				tasks: tasks(project, from)
			};
		});
	const epics = (project: string, at: number) =>
		Array.from({ length: 2 }, (_, i) => ({
			name: `${pick(['Faster', 'Simpler', 'Safer', 'Cheaper'])} ${pick(THINGS)}`,
			owner: r.person().name,
			progress: round(r.between(0.1, 1), 2),
			sprints: sprints(project, at + i * 28 * DAY)
		}));
	const projects = (codes: string[]) =>
		codes.slice(0, r.int(2, 3)).map((code) => ({
			code,
			name: `${code} ${pick(['web shop', 'mobile app', 'billing', 'warehouse'])}`,
			budget: cents(r.between(20_000, 400_000)),
			epics: epics(code, start + r.int(0, 30) * DAY)
		}));
	const departments: [string, string[]][] = [
		['Engineering', ['SHOP', 'PAY', 'APP']],
		['Operations', ['WMS', 'ROUTE', 'SCAN']],
		['Finance', ['LEDG', 'TAX', 'PAYR']]
	];
	const company = (
		name: string,
		founded: number,
		country: string,
		depts: [string, string[]][]
	) => ({
		company: name,
		founded,
		country,
		departments: depts.map(([dept, codes]) => ({
			name: dept,
			head: r.person().name,
			headcount: r.int(8, 90),
			projects: projects(codes)
		}))
	});
	return [
		company('Northwind Parcel s.r.o.', 2009, 'CZ', departments),
		company('Lakeside Freight GmbH', 2016, 'AT', departments.slice(0, 2))
	];
}

/**
 * Generates a shareholder register where every column wants a different reading: short commit-style hashes,
 * notes in Markdown (tables and lists, over several lines), an amount whose currency changes row
 * by row (yen without decimals), and a JSON dump of past transfers.
 */
export function shareholderRegistryCsv(count: number): string {
	const r = random(50);
	const { pick } = r;
	const start = Date.UTC(2019, 0, 1);
	const header = ['ID', 'Holder', 'Notes', 'Amount', 'Currency', 'Metadata'];
	const CLASSES = ['A', 'B', 'Preferred'];
	const day = () =>
		new Date(r.time(start, 7 * 365 * DAY, DAY)).toISOString().slice(0, 10);
	const rows = Array.from({ length: count }, () => {
		const id = Array.from({ length: 7 }, () => r.int(0, 15).toString(16)).join(
			''
		);
		const person = r.person();
		const currency = pick(['USD', 'EUR', 'JPY']);
		const amount =
			currency === 'JPY'
				? Math.round(r.small() * 90_000_000)
				: cents(r.small() * 600_000);
		const shareClass = pick(CLASSES);
		const transfers = Array.from({ length: r.int(0, 4) }, () => ({
			date: day(),
			from: r.person().name,
			to: person.name,
			shares: r.int(1, 400) * 25,
			legs: Array.from({ length: r.int(1, 2) }, () => ({
				class: pick(CLASSES),
				price: cents(r.between(4, 180)),
				currency
			}))
		}));
		const notes = pick([
			`**${shareClass} shares**, held directly.`,
			[
				`## ${person.name}`,
				'',
				`- Class ${shareClass}`,
				`- Voting: ${r.chance(0.7) ? 'yes' : 'no'}`,
				`- KYC checked ${day()}`
			].join('\n'),
			[
				'| Year | Dividend |',
				'| ---- | -------: |',
				...[2023, 2024, 2025].map(
					(y) => `| ${y} | ${cents(r.between(0.1, 3))} ${currency} |`
				),
				'',
				'_Paid to the registered address._'
			].join('\n'),
			'',
			`> Pledged to *${pick(['Raiffeisen', 'ČSOB', 'Mizuho', 'Citi'])}* until ${2026 + r.int(1, 4)}.\n\nSee \`pledge-${id}.pdf\`.`
		]);
		const metadata = JSON.stringify({
			holderEmail: person.email,
			class: shareClass,
			restricted: r.chance(0.2),
			transfers
		});
		return [id, person.name, notes, String(amount), currency, metadata];
	});
	return csv([header, ...rows]);
}

/**
 * Lists the kinds of value a spreadsheet rewrites when it opens a CSV, a column each, with values of
 * that kind and a note on what Excel does to the first (Excel for Microsoft 365, default settings,
 * opened and saved back).
 */
export const SPREADSHEET_TRAPS: {
	name: string;
	values: string[];
	note: string;
}[] = [
	{
		name: 'ZIP',
		values: ['00100', '01067', '10115', '02134'],
		note: 'ZIP 00100: Excel drops the leading zeroes and writes 100.'
	},
	{
		name: 'Order ID',
		values: [
			'1234567890123456789',
			'9876543210987654321',
			'1000000000000000001'
		],
		note: 'Order ID 1234567890123456789: Excel keeps 15 digits and shows 1.23457E+18. When you save it back, the last four digits are zeroes.'
	},
	{
		name: 'Card',
		values: ['4111111111111111', '5500005555555559', '6011000000000004'],
		note: 'Card 4111111111111111: Excel shows 4.11111E+15. When you save it back, the last digit is a zero.'
	},
	{
		name: 'Phone',
		values: ['+421900123456', '+420777123456', '+14155550123', '+442071234567'],
		note: 'Phone +421900123456: Excel reads a number, drops the + and shows 4.219E+11.'
	},
	{
		name: 'Date',
		values: ['2026-07-01', '2026-12-24', '2027-01-31', '2026-02-28'],
		note: 'Date 2026-07-01: Excel rewrites it in the computer’s own format, 7/1/2026 in the US.'
	},
	{
		name: 'US date',
		values: ['3/4/2026', '1/2/2026', '12/31/2026', '2/28/2026'],
		note: 'US date 3/4/2026: on a computer set to day-first dates, Excel reads 3 April, not March 4. There, 12/31/2026 stays text.'
	},
	{
		name: 'Part no.',
		values: ['03-04', '11-12', '01-02', '09-10'],
		note: 'Part no. 03-04: Excel reads a date and writes 4-Mar.'
	},
	{
		name: 'Gene',
		values: ['MARCH1', 'SEPT2', 'DEC1', 'OCT4'],
		note: 'Gene MARCH1: Excel writes 1-Mar. Geneticists renamed MARCH1 to MARCHF1 and SEPT2 to SEPTIN2 in 2020 because of it.'
	},
	{
		name: 'Product code',
		values: ['1E5', '2E3', '7E2', '9E1'],
		note: 'Product code 1E5: Excel reads 1 × 10⁵ and writes 1.00E+05.'
	},
	{
		name: 'Version',
		values: ['1.10', '2.0', '10.20', '3.00'],
		note: 'Version 1.10: Excel writes 1.1, a different version, and 3.00 as 3.'
	},
	{
		name: 'Size',
		values: ['1/2', '3/4', '5/8', '7/16'],
		note: 'Size 1/2: Excel reads a date and writes 2-Jan.'
	},
	{
		name: 'Time',
		values: ['08:05', '12:30', '23:59', '00:00'],
		note: 'Time 08:05: Excel writes 8:05.'
	},
	{
		name: 'Discount',
		values: ['12.5%', '5%', '100%', '0.5%'],
		note: 'Discount 12.5%: Excel stores 0.125 and writes 12.50%.'
	},
	{
		name: 'Active',
		values: ['true', 'false'],
		note: 'Active true: Excel writes TRUE.'
	},
	{
		name: 'Comment',
		values: ['=1+1', '-foo', 'call before 5pm', '=A1'],
		note: 'Comment =1+1: Excel runs it as a formula and writes 2. A comment starting with - (-foo) becomes #NAME?.'
	}
];

/** Draws `count` different full names, in the order drawn. */
export function names(r: ReturnType<typeof random>, count: number): string[] {
	const seen = new Set<string>();
	while (seen.size < count) seen.add(r.person().name);
	return [...seen];
}

/** Generates a novel's characters as d3's force examples write them: `{ nodes, links }`, ids are names. */
export function characterNetwork() {
	const r = random(51);
	const groups = [9, 12, 7, 10, 6, 8];
	const people = names(
		r,
		groups.reduce((a, b) => a + b, 0)
	);
	let at = 0;
	const nodes = groups.flatMap((size, g) =>
		people.slice(at, (at += size)).map((id) => ({ id, group: g + 1 }))
	);
	const links: { source: string; target: string; value: number }[] = [];
	nodes.forEach((a, i) =>
		nodes.slice(0, i).forEach((b) => {
			// Characters mostly meet within their own part of the story.
			if (r.chance(a.group === b.group ? 0.4 : 0.015))
				links.push({
					source: a.id,
					target: b.id,
					value: 1 + Math.floor(r.small() * 12)
				});
		})
	);
	return { nodes, links };
}

/** Generates a NetworkX node-link export (`json_graph.node_link_data`): numeric ids, the graph's own fields. */
export function volunteerNetwork() {
	const r = random(52);
	const nodes = Array.from({ length: 30 }, (_, id) => ({
		club: id < 16 ? 'Kitchen' : 'Garden',
		id
	}));
	const links: { source: number; target: number }[] = [];
	nodes.forEach((a) =>
		nodes.slice(0, a.id).forEach((b) => {
			if (r.chance(a.club === b.club ? 0.25 : 0.03))
				links.push({ source: b.id, target: a.id });
		})
	);
	return {
		directed: false,
		multigraph: false,
		graph: { name: 'Volunteer rota' },
		nodes,
		links
	};
}

/** Generates a metro's lines as Cytoscape desktop exports them: stations placed on the map, an edge per hop. */
export function metroMap() {
	const r = random(53);
	const PARTS = [
		['North', 'Old', 'Market', 'River', 'Castle', 'Park', 'Mill', 'Bridge'],
		['Square', 'Street', 'Gardens', 'Cross', 'Yard', 'Hill', 'Gate', 'Quay']
	];
	const stationNames = PARTS[0].flatMap((a) =>
		PARTS[1].map((b) => `${a} ${b}`)
	);
	const LINES = ['Red', 'Blue', 'Green', 'Yellow'];
	const nodes: {
		data: Record<string, unknown>;
		position: { x: number; y: number };
	}[] = [];
	const edges: { data: Record<string, unknown> }[] = [];
	// Every line crosses the center at its own angle and stops at the one station there.
	let hub: string | undefined;
	LINES.forEach((line, l) => {
		const angle = (l / LINES.length) * Math.PI + r.between(-0.2, 0.2);
		const stops = r.int(10, 16);
		const middle = Math.floor(stops / 2);
		let previous: string | undefined;
		for (let s = 0; s < stops; s++) {
			const along =
				s === middle ? 0 : (s - middle) * 900 + r.between(-150, 150);
			const x = Math.round(
				Math.cos(angle) * along + (s === middle ? 0 : r.between(-200, 200))
			);
			const y = Math.round(
				Math.sin(angle) * along + (s === middle ? 0 : r.between(-200, 200))
			);
			const shared = s === middle ? hub : undefined;
			const id = shared ?? `n${nodes.length}`;
			if (s === middle) hub = id;
			if (!shared)
				nodes.push({
					data: {
						id,
						name: stationNames[nodes.length % stationNames.length],
						SUID: 1000 + nodes.length,
						selected: false
					},
					position: { x, y }
				});
			if (previous)
				edges.push({
					data: {
						id: `e${edges.length}`,
						source: previous,
						target: id,
						line,
						minutes: r.int(1, 4),
						interaction: line,
						selected: false
					}
				});
			previous = id;
		}
	});
	return {
		format_version: '1.0',
		generated_by: 'cytoscape-3.10.2',
		target_cytoscapejs_version: '~2.1',
		data: {
			name: 'Metro',
			SUID: 52,
			selected: true
		},
		elements: { nodes, edges }
	};
}

/** Generates a collaboration network as graphology serializes it: `key` and `attributes`, placed by a layout. */
export function researchNetwork() {
	const r = random(54);
	const COUNTRIES = [
		'Czech Republic',
		'Germany',
		'Austria',
		'Poland',
		'Portugal',
		'Norway'
	];
	const TYPES = ['University', 'Research center', 'Company', 'Public body'];
	const centers = COUNTRIES.map((_, i) => ({
		x: Math.cos((i / COUNTRIES.length) * 2 * Math.PI) * 600,
		y: Math.sin((i / COUNTRIES.length) * 2 * Math.PI) * 600
	}));
	const nodes = Array.from({ length: 360 }, (_, i) => {
		const c = r.int(0, COUNTRIES.length - 1);
		return {
			key: String(100 + i),
			attributes: {
				label: `${r.pick(PARTS_OF_NAMES)} ${r.pick(TYPES)} ${i}`,
				country: COUNTRIES[c],
				actor_type: r.pick(TYPES),
				x: round(centers[c].x + r.normal() * 120, 2),
				y: round(centers[c].y + r.normal() * 120, 2),
				size: round(1 + r.small() * 9, 2)
			}
		};
	});
	const edges = Array.from({ length: 1400 }, (_, i) => {
		const a = r.int(0, nodes.length - 1);
		// Mostly within a country.
		const near = nodes.filter(
			(n) => n.attributes.country === nodes[a].attributes.country
		);
		const b = r.chance(0.85)
			? near[r.int(0, near.length - 1)]
			: nodes[r.int(0, nodes.length - 1)];
		return {
			key: String(i),
			source: nodes[a].key,
			target: b.key,
			undirected: true
		};
	});
	return {
		attributes: {},
		options: {
			type: 'undirected',
			multi: true,
			allowSelfLoops: true
		},
		nodes,
		edges
	};
}

export const PARTS_OF_NAMES = [
	'Applied',
	'Central',
	'National',
	'Northern',
	'Open',
	'Technical'
];

/** Lists airports with where they are: a flight's distance is the great circle between them. */
export const AIRPORTS: [string, number, number][] = [
	['FRA', 50.03, 8.57],
	['AMS', 52.31, 4.76],
	['MUC', 48.35, 11.79],
	['VIE', 48.11, 16.57],
	['PRG', 50.1, 14.26],
	['WAW', 52.17, 20.97],
	['CPH', 55.62, 12.65],
	['ZRH', 47.46, 8.55],
	['BER', 52.37, 13.5],
	['LIS', 38.77, -9.13],
	['OSL', 60.19, 11.1],
	['BUD', 47.44, 19.26],
	['ARN', 59.65, 17.92],
	['HEL', 60.32, 24.96],
	['ATH', 37.94, 23.94],
	['BTS', 48.17, 17.21],
	['KRK', 50.08, 19.78],
	['BRQ', 49.15, 16.69],
	['RIX', 56.92, 23.97],
	['LJU', 46.22, 14.46]
];

/** Generates flights as a table: origin and destination share their airports, so the rows make a network. */
export function flights() {
	const r = random(55);
	const start = Date.UTC(2026, 0, 1);
	const km = (
		[, lat1, lon1]: (typeof AIRPORTS)[number],
		[, lat2, lon2]: (typeof AIRPORTS)[number]
	) => {
		const rad = Math.PI / 180;
		const a =
			Math.sin(((lat2 - lat1) * rad) / 2) ** 2
			+ Math.cos(lat1 * rad)
				* Math.cos(lat2 * rad)
				* Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
		return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)));
	};
	return Array.from({ length: 1500 }, () => {
		const from = r.pick(AIRPORTS);
		let to = r.pick(AIRPORTS);
		while (to === from) to = r.pick(AIRPORTS);
		return {
			date: new Date(r.time(start, 90 * DAY, 5 * MINUTE))
				.toISOString()
				.slice(0, 16)
				.replace('T', ' '),
			// Most leave on time or a little early; a few are very late.
			delay: Math.round(r.small() * 120 - 8),
			distance: km(from, to),
			origin: from[0],
			destination: to[0]
		};
	});
}

export const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/**
 * Generates an RSS 2.0 feed (rssboard.org's specification): the channel's own fields, then items with a
 * GUID, categories (several on some), an author in Dublin Core and, on the podcast episodes, an
 * enclosure. Descriptions hold HTML, escaped or in CDATA, as feeds write it.
 */
export function rssFeed(): string {
	const r = random(73);
	const posts: [string, string[]][] = [
		['Version 4.2 ships with offline sync', ['Releases']],
		['How we cut cold starts in half', ['Engineering']],
		['Meet the people behind the translations', ['Community']],
		['Patch for the session cookie issue', ['Security', 'Releases']],
		['Episode: what local-first means to us', ['Podcast']],
		['Dark mode, finally', ['Releases']],
		['Profiling a 100k-row table', ['Engineering']],
		['Our first community meetup in Brno', ['Community']],
		['Episode: shipping a browser extension', ['Podcast', 'Engineering']],
		['Why we dropped the backend', ['Engineering', 'Security']],
		['Keyboard shortcuts for everything', ['Releases']],
		['Episode: designing for screen readers', ['Podcast']]
	];
	let t = Date.UTC(2026, 10, 10, 9);
	const items = posts.map(([title, categories], i) => {
		t -= r.int(1, 5) * DAY + r.int(0, 8) * HOUR;
		const link = `https://blog.example.org/${slug(title)}`;
		const episode = title.startsWith('Episode');
		const author = r.person();
		const summary = `${title}: <b>${r.int(2, 9)} minute</b> read.`;
		return xmlElement('item', {}, [
			xmlElement('title', {}, xmlText(title)),
			xmlElement('link', {}, link),
			xmlElement(
				'description',
				{},
				i % 3 === 0 ? `<![CDATA[<p>${summary}</p>]]>` : xmlText(summary)
			),
			...categories.map((c) => xmlElement('category', {}, c)),
			xmlElement('dc:creator', {}, xmlText(author.name)),
			xmlElement('pubDate', {}, new Date(t).toUTCString()),
			xmlElement('guid', { isPermaLink: 'true' }, link),
			...(episode
				? [
						xmlElement('enclosure', {
							url: `https://cdn.example.org/podcast/${slug(title)}.mp3`,
							length: r.int(18, 60) * 1_000_000,
							type: 'audio/mpeg'
						})
					]
				: [])
		]);
	});
	const channel = xmlElement('channel', {}, [
		xmlElement('title', {}, 'Example Blog'),
		xmlElement('link', {}, 'https://blog.example.org/'),
		xmlElement(
			'description',
			{},
			'Releases, engineering notes and the podcast'
		),
		xmlElement('language', {}, 'en-us'),
		xmlElement(
			'lastBuildDate',
			{},
			new Date(Date.UTC(2026, 10, 10, 9)).toUTCString()
		),
		xmlElement('atom:link', {
			href: 'https://blog.example.org/feed.xml',
			rel: 'self',
			type: 'application/rss+xml'
		}),
		'<!-- Minutes a reader may cache the feed for -->',
		xmlElement('ttl', {}, '60'),
		...items
	]);
	return `${XML_DECLARATION}\n${xmlElement(
		'rss',
		{
			version: '2.0',
			'xmlns:atom': 'http://www.w3.org/2005/Atom',
			'xmlns:dc': 'http://purl.org/dc/elements/1.1/'
		},
		[channel]
	)}\n`;
}

/**
 * Generates a JUnit XML report as Maven Surefire and Gradle write it: suites with their counts and times as
 * attributes, cases that passed (empty), failed (a message, a type, the stack trace as text) or
 * were skipped, and a suite's captured output.
 */
export function junitReport(): string {
	const r = random(74);
	const suites = [
		[
			'orders.CartTest',
			[
				'addsItem',
				'removesItem',
				'mergesDuplicates',
				'emptiesCart',
				'keepsCouponOnReload'
			]
		],
		['orders.PriceTest', ['roundsHalfUp', 'appliesVat', 'convertsCurrency']],
		[
			'orders.CheckoutIT',
			[
				'paysByCard',
				'paysByTransfer',
				'declinesExpiredCard',
				'retriesOnTimeout',
				'sendsReceipt',
				'reservesStock'
			]
		],
		[
			'users.LoginTest',
			['acceptsPassword', 'locksAfterFiveFailures', 'refreshesToken']
		],
		['users.ProfileTest', ['savesAvatar']]
	] as const;
	let total = {
		tests: 0,
		failures: 0,
		skipped: 0,
		time: 0
	};
	let at = Date.UTC(2026, 10, 10, 8, 0, 0);
	const stamp = (t: number) => new Date(t).toISOString().slice(0, 19);
	const xmlSuites = suites.map(([suite, names]) => {
		let failures = 0;
		let skipped = 0;
		let suiteTime = 0;
		const cases = names.map((name) => {
			if (name === 'paysByTransfer' || name === 'declinesExpiredCard') {
				skipped++;
				return xmlElement(
					'testcase',
					{
						name,
						classname: suite,
						time: 0
					},
					[
						xmlElement('skipped', {
							message: 'Disabled until the payment sandbox is back'
						})
					]
				);
			}
			const time = round(
				suite.endsWith('IT') ? r.between(0.4, 3.5) : r.small() * 0.2,
				3
			);
			suiteTime += time;
			if (r() < 0.15) {
				failures++;
				const [expected, actual] = [r.int(1, 5), r.int(6, 9)];
				const message = `expected: <${expected}> but was: <${actual}>`;
				const trace = [
					`org.opentest4j.AssertionFailedError: ${message}`,
					`\tat org.junit.jupiter.api.AssertionUtils.fail(AssertionUtils.java:55)`,
					`\tat ${suite}.${name}(${suite.split('.')[1]}.java:${r.int(20, 140)})`
				].join('\n');
				return xmlElement(
					'testcase',
					{
						name,
						classname: suite,
						time
					},
					[
						xmlElement(
							'failure',
							{ message, type: 'org.opentest4j.AssertionFailedError' },
							xmlText(trace)
						)
					]
				);
			}
			return xmlElement('testcase', {
				name,
				classname: suite,
				time
			});
		});
		suiteTime = round(suiteTime, 3);
		total = {
			tests: total.tests + names.length,
			failures: total.failures + failures,
			skipped: total.skipped + skipped,
			time: round(total.time + suiteTime, 3)
		};
		const timestamp = stamp(at);
		at += Math.ceil(suiteTime) * 1000;
		return xmlElement(
			'testsuite',
			{
				name: suite,
				tests: names.length,
				failures,
				errors: 0,
				skipped,
				time: suiteTime,
				timestamp,
				hostname: 'ci-runner-3'
			},
			[
				xmlElement('properties', {}, [
					xmlElement('property', { name: 'java.version', value: '21.0.5' }),
					xmlElement('property', { name: 'os.name', value: 'Linux' })
				]),
				...cases,
				...(suite.endsWith('IT')
					? [
							xmlElement(
								'system-out',
								{},
								'<![CDATA[Started sandbox on port 8089\nStopped sandbox]]>'
							)
						]
					: [])
			]
		);
	});
	return `${XML_DECLARATION}\n${xmlElement(
		'testsuites',
		{
			name: 'orders-service',
			...total,
			errors: 0
		},
		xmlSuites
	)}\n`;
}

/** Generates a sitemap (sitemaps.org protocol 0.9): one `url` a page, its last change, how often and how much it matters. */
export function sitemap(): string {
	const r = random(75);
	const sections: [string, string[], string, number][] = [
		['', [''], 'daily', 1],
		[
			'products/',
			[
				'desks',
				'chairs',
				'lamps',
				'shelves',
				'monitor-arms',
				'cable-trays',
				'footrests',
				'whiteboards'
			],
			'weekly',
			0.8
		],
		[
			'guides/',
			[
				'standing-desk-setup',
				'choosing-a-chair',
				'lighting-your-desk',
				'cable-management',
				'small-office-layouts'
			],
			'monthly',
			0.6
		],
		[
			'help/',
			['shipping', 'returns', 'warranty', 'assembly', 'contact'],
			'yearly',
			0.4
		],
		['about/', ['', 'careers', 'press'], 'yearly', 0.3]
	];
	const urls = sections.flatMap(([dir, pages, changefreq, priority]) =>
		pages.map((page) => {
			const lastmod = new Date(
				Date.UTC(2026, 10, 10)
					- r.int(0, changefreq === 'yearly' ? 300 : 40) * DAY
			)
				.toISOString()
				.slice(0, 10);
			return xmlElement('url', {}, [
				xmlElement('loc', {}, `https://shop.example.com/${dir}${page}`),
				xmlElement('lastmod', {}, lastmod),
				xmlElement('changefreq', {}, changefreq),
				xmlElement('priority', {}, priority.toFixed(1))
			]);
		})
	);
	return `${XML_DECLARATION}\n${xmlElement(
		'urlset',
		{ xmlns: 'http://www.sitemaps.org/schemas/sitemap/0.9' },
		urls
	)}\n`;
}

/**
 * Generates a Maven project file (POM 4.0.0): coordinates, properties, dependencies with their scopes, and
 * build plugins with their configuration. Its comments explain the elements under them.
 */
export function mavenPom(): string {
	const dependency = (
		groupId: string,
		artifactId: string,
		version?: string,
		scope?: string
	) =>
		xmlElement('dependency', {}, [
			xmlElement('groupId', {}, groupId),
			xmlElement('artifactId', {}, artifactId),
			...(version ? [xmlElement('version', {}, version)] : []),
			...(scope ? [xmlElement('scope', {}, scope)] : [])
		]);
	const plugin = (
		artifactId: string,
		version: string,
		configuration: string[]
	) =>
		xmlElement('plugin', {}, [
			xmlElement('groupId', {}, 'org.apache.maven.plugins'),
			xmlElement('artifactId', {}, artifactId),
			xmlElement('version', {}, version),
			xmlElement('configuration', {}, configuration)
		]);
	const project = xmlElement(
		'project',
		{
			xmlns: 'http://maven.apache.org/POM/4.0.0',
			'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
			'xsi:schemaLocation':
				'http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd'
		},
		[
			xmlElement('modelVersion', {}, '4.0.0'),
			'<!-- What other projects depend on this one by -->',
			xmlElement('groupId', {}, 'org.example.shop'),
			xmlElement('artifactId', {}, 'orders-service'),
			xmlElement('version', {}, '2.4.0-SNAPSHOT'),
			xmlElement('packaging', {}, 'jar'),
			xmlElement('name', {}, 'Orders service'),
			'<!-- Versions used in more than one place below -->',
			xmlElement('properties', {}, [
				xmlElement('java.version', {}, '21'),
				xmlElement('project.build.sourceEncoding', {}, 'UTF-8'),
				xmlElement('spring-boot.version', {}, '3.3.5'),
				xmlElement('testcontainers.version', {}, '1.20.3')
			]),
			xmlElement('dependencies', {}, [
				dependency(
					'org.springframework.boot',
					'spring-boot-starter-web',
					'${spring-boot.version}'
				),
				dependency(
					'org.springframework.boot',
					'spring-boot-starter-data-jpa',
					'${spring-boot.version}'
				),
				dependency('org.postgresql', 'postgresql', '42.7.4', 'runtime'),
				dependency(
					'com.fasterxml.jackson.datatype',
					'jackson-datatype-jsr310',
					'2.18.1'
				),
				'<!-- Only on the test classpath: not shipped -->',
				dependency('org.junit.jupiter', 'junit-jupiter', '5.11.3', 'test'),
				dependency(
					'org.testcontainers',
					'postgresql',
					'${testcontainers.version}',
					'test'
				),
				dependency('org.mockito', 'mockito-core', '5.14.2', 'test')
			]),
			xmlElement('build', {}, [
				xmlElement('plugins', {}, [
					plugin('maven-compiler-plugin', '3.13.0', [
						xmlElement('release', {}, '${java.version}'),
						xmlElement('parameters', {}, 'true')
					]),
					plugin('maven-surefire-plugin', '3.5.2', [
						xmlElement('includes', {}, [
							xmlElement('include', {}, '**/*Test.java')
						]),
						xmlElement('redirectTestOutputToFile', {}, 'true')
					]),
					plugin('maven-failsafe-plugin', '3.5.2', [
						xmlElement('includes', {}, [
							xmlElement('include', {}, '**/*IT.java')
						])
					])
				])
			])
		]
	);
	return `${XML_DECLARATION}\n${project}\n`;
}

/** Holds Kubernetes manifests, several documents in one file, the comments explaining the keys under them. */
export const KUBERNETES_MANIFESTS = `# The shop's web front end and the cache behind it.
apiVersion: v1
kind: Service
metadata:
  name: cache
  labels:
    app: shop
    tier: backend
spec:
  ports:
    - port: 6379
      targetPort: 6379
  selector:
    app: shop
    tier: backend
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cache
spec:
  selector:
    matchLabels:
      app: shop
      tier: backend
  # One copy: the cache can be rebuilt, so it isn't replicated.
  replicas: 1
  template:
    metadata:
      labels:
        app: shop
        tier: backend
    spec:
      containers:
        - name: cache
          image: valkey/valkey:8 # any Redis-compatible server
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
          ports:
            - containerPort: 6379
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: web-settings
data:
  # Where the web front end finds the cache.
  CACHE_HOST: cache
  CURRENCY: EUR
  ITEMS_PER_PAGE: '48'
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  selector:
    matchLabels:
      app: shop
      tier: frontend
  # Three copies, so one can restart during a release.
  replicas: 3
  template:
    metadata:
      labels:
        app: shop
        tier: frontend
    spec:
      containers:
        - name: web
          image: registry.example.com/shop/web:2.14.0
          envFrom:
            - configMapRef:
                name: web-settings
          resources:
            requests:
              cpu: 250m
              memory: 256Mi
            limits:
              memory: 512Mi
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: web
  labels:
    app: shop
    tier: frontend
spec:
  # Reachable from outside the cluster.
  type: LoadBalancer
  ports:
    - port: 80
      targetPort: 8080
  selector:
    app: shop
    tier: frontend
`;

/**
 * Holds a Python project's settings as `pyproject.toml` writes them: the project, its dependencies, and
 * each tool's table, comments beside the keys.
 */
export const PYTHON_PROJECT = `# A made-up warehouse tool's project file.
[project]
name = "shelfwise"
version = "0.4.1"
description = "Counts what a warehouse holds, shelf by shelf"
readme = "README.md"
requires-python = ">=3.11"
license = { text = "MIT" }
authors = [
  { name = "Jana Nováková", email = "jana@example.com" },
  { name = "Petr Malý", email = "petr@example.com" },
]
dependencies = [
  "httpx>=0.27",
  "pydantic>=2.7,<3",
  "rich>=13.7",
]

[project.optional-dependencies]
dev = ["pytest>=8.2", "ruff>=0.5"]

[project.scripts]
shelfwise = "shelfwise.cli:main"

[project.urls]
Homepage = "https://example.com/shelfwise"
Changelog = "https://example.com/shelfwise/changes"

[build-system]
requires = ["hatchling>=1.24"]
build-backend = "hatchling.build"

[tool.ruff]
line-length = 100
target-version = "py311"

[tool.ruff.lint]
select = ["E", "F", "I", "UP"]
ignore = ["E501"]

[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = "-q"

# One entry per warehouse the tool was tried in.
[[tool.shelfwise.sites]]
name = "Brno"
zones = 4
opened = 2019-03-01
counted = 2026-11-20T06:00:00+01:00

[[tool.shelfwise.sites]]
name = "Wien"
zones = 6
opened = 2021-09-15
counted = 2026-11-21T06:30:00+01:00
`;

export const KEYED_RECORDS = {
	'cs-CZ': {
		language: 'Czech',
		speakers: 10700000,
		rtl: false,
		coverage: 0.98
	},
	'de-DE': {
		language: 'German',
		speakers: 95000000,
		rtl: false,
		coverage: 1
	},
	'ar-SA': {
		language: 'Arabic',
		speakers: 274000000,
		rtl: true,
		coverage: 0.61
	},
	'pl-PL': {
		language: 'Polish',
		speakers: 40000000,
		rtl: false,
		coverage: 0.87
	}
};

export const ROWS_WITH_HEADER = [
	['region', 'quarter', 'revenue', 'growthRate'],
	['EU', 'Q1', 1250000, 0.042],
	['EU', 'Q2', 1310000, 0.048],
	['US', 'Q1', 2100000, -0.012],
	['US', 'Q2', 2240000, 0.067]
];

export const PAGINATED_RESPONSE = {
	meta: {
		page: 1,
		perPage: 3,
		totalCount: 1287,
		requestId: 'req_8f2a91',
		elapsedMs: 42
	},
	links: {
		self: 'https://api.example.com/v1/files?page=1',
		next: 'https://api.example.com/v1/files?page=2'
	},
	items: [
		{
			id: 'f_1',
			name: 'invoice-2026-09.pdf',
			sizeBytes: 482113,
			mimeType: 'application/pdf',
			updatedAt: '2026-09-30T16:02:11Z',
			shared: true
		},
		{
			id: 'f_2',
			name: 'logo.svg',
			sizeBytes: 5320,
			mimeType: 'image/svg+xml',
			updatedAt: '2026-08-14T08:40:00Z',
			shared: false
		},
		{
			id: 'f_3',
			name: 'backup.tar.gz',
			sizeBytes: 7340032000,
			mimeType: 'application/gzip',
			updatedAt: '2026-10-01T02:00:00Z',
			shared: false
		}
	]
};

export const SCHEMA_REFS = {
	openapi: '3.1.0',
	info: { title: 'Pet shop', version: '1.0.0' },
	paths: {
		'/pets': {
			get: {
				summary: 'List pets',
				parameters: [{ $ref: '#/components/parameters/Limit' }],
				responses: {
					200: {
						description: 'OK',
						content: {
							'application/json': {
								schema: {
									type: 'array',
									items: { $ref: '#/components/schemas/Pet' }
								}
							}
						}
					},
					default: { $ref: '#/components/responses/Problem' }
				}
			}
		},
		'/pets/{id}': {
			get: {
				summary: 'Get a pet',
				responses: {
					200: {
						description: 'OK',
						content: {
							'application/json': {
								schema: {
									$ref: '#/components/schemas/Pet',
									description: 'The pet, with its owner'
								}
							}
						}
					},
					404: { $ref: '#/components/responses/NotFound' }
				}
			}
		}
	},
	components: {
		schemas: {
			Pet: {
				type: 'object',
				required: ['id', 'name'],
				properties: {
					id: { type: 'integer' },
					name: { type: 'string' },
					owner: { $ref: '#/components/schemas/Owner' }
				}
			},
			Owner: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					pets: {
						type: 'array',
						items: { $ref: '#/components/schemas/Pet' }
					}
				}
			}
		},
		parameters: {
			Limit: {
				name: 'limit',
				in: 'query',
				schema: { type: 'integer', maximum: 100 }
			}
		},
		responses: {
			Problem: { description: 'Something went wrong' }
		}
	}
};

export const DOTNET_REFERENCES = {
	$id: '1',
	customers: {
		$id: '2',
		$values: [
			{
				$id: '3',
				id: 7,
				name: 'Ann Novak',
				city: 'Prague'
			},
			{
				$id: '4',
				id: 8,
				name: 'Bob Smith',
				city: 'Vienna'
			}
		]
	},
	orders: {
		$id: '5',
		$values: [
			{
				$id: '6',
				id: 1001,
				total: 120.5,
				currency: 'EUR',
				customer: { $ref: '3' }
			},
			{
				$id: '7',
				id: 1002,
				total: 89,
				currency: 'EUR',
				customer: { $ref: '4' }
			},
			{
				$id: '8',
				id: 1003,
				total: 15.99,
				currency: 'EUR',
				customer: { $ref: '3' }
			}
		]
	}
};

export const USER_PROFILE = {
	id: 4821,
	username: 'cleo.berg',
	displayName: 'Cleo Berg',
	email: 'cleo@example.com',
	avatar: 'https://i.pravatar.cc/120?img=47',
	homepage: 'https://cleo.example.com',
	role: 'admin',
	status: 'active',
	verified: true,
	createdAt: '2023-04-12T09:15:00Z',
	lastLoginAt: 1760340000,
	favoriteColor: '#7c3aed',
	roles: ['admin', 'billing', 'support'],
	address: {
		street: 'Vinohradská 12',
		city: 'Prague',
		zip: '12000',
		country: 'CZ',
		lat: 50.0755381,
		lng: 14.4378005
	},
	settings: {
		theme: 'dark',
		language: 'cs',
		notifications: {
			email: true,
			sms: false,
			push: true
		},
		quietHours: { from: '22:00', to: '07:00' }
	},
	bio: 'Runs the support desk.\nLikes long hikes and short meetings.',
	subscription: {
		plan: 'pro',
		priceMonthly: 19,
		currency: 'EUR',
		renewsOn: '2026-11-01'
	}
};

export const JSON_IN_A_STRING = {
	webhook: 'order.updated',
	deliveries: [
		{
			id: 'evt_01',
			status: 'success',
			responseCode: 200,
			durationMs: 184,
			payload:
				'{"orderId":100231,"status":"shipped","amount":129.9,"currency":"EUR"}'
		},
		{
			id: 'evt_02',
			status: 'failed',
			responseCode: 503,
			durationMs: 30012,
			payload:
				'{"orderId":100232,"status":"cancelled","amount":0,"currency":"EUR"}',
			error: 'Upstream timed out'
		}
	],
	config:
		'{"retries":3,"backoff":"exponential","endpoints":["https://hooks.example.com/a"]}'
};

/** Holds look-alike values: the second row's login, site and attachment each hide something. */
export const LOOK_ALIKES = [
	{ login: 'admin', site: 'paypal.com', attachment: 'invoice.pdf' },
	// A zero-width space, a Cyrillic a, a character that turns the text's direction.
	{
		login: 'admin\u200b',
		site: 'p\u0430ypal.com',
		attachment: 'invoice\u202efdp.exe'
	}
];

/**
 * Generates a load test's results: the slowest 5% of response times, in milliseconds, for each
 * number of users at once and each size of request, with both scales beside the grid.
 */
export function loadTest() {
	const r = random(97);
	const users = [10, 25, 50, 100, 200, 400];
	const payloadKb = [1, 10, 100, 1000];
	return {
		endpoint: 'POST /api/orders',
		users,
		payloadKb,
		p95Ms: users.map((u) =>
			payloadKb.map((kb) =>
				Math.round(40 + u * 0.6 + kb * 0.35 + (u * kb) / 900 + r.int(0, 15))
			)
		)
	};
}

/** Holds each environment's log level, for the environment config example. */
export const LOG_LEVEL = {
	dev: 'debug',
	staging: 'info',
	prod: 'warn'
};

/**
 * Generates two months of a payroll run, as a reviewer compares them: a raise approved as expected, one
 * approved but not paid, a bonus that jumped with nobody explaining it, someone who left and a new hire,
 * with notes. Made up, its people included.
 */
export function payrollRuns() {
	const header = 'id,name,department,salary,bonus';
	const csv = (rows: (string | number)[][]) =>
		`${[header, ...rows.map((r) => r.join(','))].join('\n')}\n`;
	const october = [
		['E01', 'Anna Horváthová', 'Finance', 3200, 0],
		['E04', 'Peter Kováč', 'Sales', 2800, 150],
		['E09', 'Mária Szabóová', 'Sales', 2650, 0],
		['E12', 'Tomáš Novák', 'IT', 3900, 0],
		['E17', 'Jana Dvořáková', 'IT', 3000, 0],
		['E20', 'Lukáš Bartoš', 'Warehouse', 2400, 0],
		['E23', 'Eva Králová', 'Finance', 3100, 200]
	];
	const november = [
		['E01', 'Anna Horváthová', 'Finance', 3200, 0],
		['E04', 'Peter Kováč', 'Sales', 2800, 150],
		['E12', 'Tomáš Novák', 'IT', 3900, 0],
		['E17', 'Jana Dvořáková', 'IT', 3300, 0],
		['E20', 'Lukáš Bartoš', 'Warehouse', 2400, 0],
		['E23', 'Eva Králová', 'Finance', 3100, 2000],
		['E31', 'Petr Dvořák', 'Warehouse', 2350, 0]
	];
	return {
		'pay.2026-10.csv': csv(october),
		'pay.2026-11.csv': csv(november),
		'payroll.aui.json': {
			$: {
				expected: {
					E17: {
						salary: {
							from: 3000,
							to: 3300,
							note: 'Raise from November, HR ticket 412.'
						}
					},
					E20: {
						salary: { from: 2400, to: 2600, note: 'Raise agreed in October.' }
					}
				},
				notes: {
					E09: 'Left on 31 October; October was the last pay.',
					E31: 'Started on 3 November.'
				}
			},
			salary: { currency: 'EUR' },
			bonus: { currency: 'EUR' }
		}
	};
}

/**
 * Generates a pipeline's config before and after a change that moved most of its keys and changed one
 * connection string, as shown in a line diff: dozens of lines, one change that matters.
 */
export function reorderedConfig() {
	return {
		'pipeline.before.yaml': `dag_id: nightly_orders
schedule: '0 2 * * *'
owner: data-team
retries: 3
retry_delay_minutes: 10
connections:
  warehouse: postgres://warehouse.internal:5432/analytics
  source: mysql://shop-db.internal:3306/shop
tasks:
  - id: extract_orders
    pool: default
  - id: load_orders
    pool: warehouse
tags: [orders, nightly]
`,
		'pipeline.after.yaml': `tags: [orders, nightly]
dag_id: nightly_orders
retries: 3
owner: data-team
retry_delay_minutes: 10
schedule: '0 2 * * *'
connections:
  source: mysql://shop-db.internal:3306/shop
  warehouse: postgres://warehouse-v2.internal:5432/analytics
tasks:
  - pool: default
    id: extract_orders
  - pool: warehouse
    id: load_orders
`
	};
}
