// Writes the large fixtures of the skill's evals, the same on every run, and prints the answers
// the cases expect, worked out here from the generated numbers, not with the CLI.
// Run: node plugins/arbitrary-ui/evals/fixtures/generate.mjs
import { writeFileSync } from 'node:fs';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Gives numbers in [0, 1) from a fixed seed (mulberry32), so the files never change. */
function random(seed) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const day = (start, offset) =>
	new Date(Date.UTC(2026, start, 1) + offset * 86400000)
		.toISOString()
		.slice(0, 10);
const money = (cents) => (cents / 100).toFixed(2);

// orders.csv: a plain export, comma-separated, dates as ISO, amounts in two currencies.
{
	const r = random(7);
	const countries = ['DE', 'AT', 'CZ', 'SK', 'PL', 'US', 'GB'];
	const statuses = [
		'delivered',
		'delivered',
		'delivered',
		'shipped',
		'cancelled',
		'refunded'
	];
	const lines = ['id,date,customer,country,status,amount,currency'];
	const delivered = { EUR: 0, USD: 0 };
	const deliveredBy = {};
	const rows = [];
	for (let i = 0; i < 5000; i++) {
		const country = pick(r, countries);
		const currency = country === 'US' ? 'USD' : 'EUR';
		const status = pick(r, statuses);
		const cents = Math.round(500 + r() * 49500);
		const row = [
			100000 + i,
			day(0, Math.floor(r() * 365)),
			`C-${Math.floor(r() * 900) + 100}`,
			country,
			status,
			money(cents),
			currency
		];
		rows.push(row);
		lines.push(row.join(','));
		if (status === 'delivered') {
			delivered[currency] += cents;
			deliveredBy[country] = (deliveredBy[country] ?? 0) + 1;
		}
	}
	writeFileSync(join(here, 'orders.csv'), `${lines.join('\n')}\n`);
	// orders.parquet: the same rows as a warehouse would write them, typed and compressed.
	const column = (i, name, type, of = (v) => v) => ({
		name,
		type,
		data: rows.map((row) => of(row[i]))
	});
	writeFileSync(
		join(here, 'orders.parquet'),
		new Uint8Array(
			parquetWriteBuffer({
				columnData: [
					column(0, 'id', 'INT32'),
					column(1, 'date', 'TIMESTAMP', (d) => new Date(`${d}T00:00:00Z`)),
					column(2, 'customer', 'STRING'),
					column(3, 'country', 'STRING'),
					column(4, 'status', 'STRING'),
					column(5, 'amount', 'DOUBLE', Number),
					column(6, 'currency', 'STRING')
				]
			})
		)
	);
	const top = Object.entries(deliveredBy).sort((a, b) => b[1] - a[1]);
	console.log(
		'orders.csv: delivered EUR',
		money(delivered.EUR),
		'USD',
		money(delivered.USD)
	);
	console.log(
		'orders.csv: delivered orders by country',
		top.map(([c, n]) => `${c} ${n}`).join(', ')
	);
}

// bank-statement.csv: a bank's export, `key;value` lines above the table, semicolons, Czech
// numbers (space between thousands, decimal comma) and dates (31.12.2026).
{
	const r = random(11);
	const czech = (cents) => {
		const sign = cents < 0 ? '-' : '';
		const [whole, part] = money(Math.abs(cents)).split('.');
		return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${part}`;
	};
	const czDate = (iso) => iso.split('-').reverse().join('.');
	const payees = [
		'Albert',
		'Lidl',
		'ČEZ Prodej',
		'O2 Czech Republic',
		'Pražská plynárenská',
		'Alza.cz; e-shop',
		'Rohlik.cz',
		'Bolt',
		'Lékárna Dr.Max'
	];
	const rows = [];
	let out = 0;
	let biggest = 0;
	let incoming = 0;
	for (let i = 0; i < 3000; i++) {
		const date = czDate(day(0, Math.floor((i / 3000) * 365)));
		if (r() < 0.06) {
			const cents = Math.round(2000000 + r() * 6000000);
			incoming += cents;
			rows.push([
				date,
				czech(cents),
				'Acme s.r.o.',
				`Faktura ${2026000 + i}`,
				'Příchozí platba'
			]);
		} else {
			const cents = -Math.round(
				1000 + (r() < 0.05 ? r() * 3000000 : r() * 300000)
			);
			out += cents;
			biggest = Math.min(biggest, cents);
			const payee = pick(r, payees);
			rows.push([
				date,
				czech(cents),
				payee.includes(';') ? `"${payee}"` : payee,
				'',
				'Platba kartou'
			]);
		}
	}
	const opening = 15000000;
	const header = [
		'Číslo účtu;2900123456/2010',
		'IBAN;CZ0720100000002900123456',
		'Měna;CZK',
		`Počáteční zůstatek;${czech(opening)}`,
		`Konečný zůstatek;${czech(opening + incoming + out)}`,
		'Období od;01.01.2026',
		'Období do;31.12.2026',
		'',
		'Datum;Částka;Protistrana;Zpráva;Typ'
	];
	writeFileSync(
		join(here, 'bank-statement.csv'),
		`${[...header, ...rows.map((r) => r.join(';'))].join('\n')}\n`
	);
	console.log(
		'bank-statement.csv: out',
		money(out),
		'CZK; biggest payment',
		money(biggest),
		'CZK'
	);
}
