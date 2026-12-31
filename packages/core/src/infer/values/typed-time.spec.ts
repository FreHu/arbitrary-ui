// Holds a typed time to what its cell then shows: random times and zones, half of them beside a change of clocks,
// over every spelling a time can be written in. The one way to know a second way to go between a clock and a moment.
import { describe, expect, it } from 'vitest';
import type { FieldOptions } from '../aui';
import { random } from '../infer-testing';
import { shownTimes } from './shown-time';
import { sourceReader } from './source-locale';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './time-units';
import { typedDay } from './typed-edit';
import { wallTime } from './wall-time';
import type { DayOrder } from './written-as';

// Lord Howe moves by half an hour, São Paulo at midnight; Apia left out a day; Prague and London change at once.
const ZONES = [
	'UTC',
	'Europe/Prague',
	'Europe/London',
	'America/New_York',
	'America/Chicago',
	'America/St_Johns',
	'America/Sao_Paulo',
	'Australia/Lord_Howe',
	'Asia/Kathmandu',
	'Pacific/Apia'
];
const FROM = Date.UTC(2005, 0, 1);
const TO = Date.UTC(2030, 0, 1);

/** Lists the times on a zone's clock at which it changes, to the hour. */
const changes = new Map(
	ZONES.map((zone) => {
		const ahead = (ms: number) => wallTime(ms, zone) - ms;
		const found: number[] = [];
		for (let day = FROM; day < TO; day += DAY_MS) {
			if (ahead(day) === ahead(day + DAY_MS)) continue;
			let at = day;
			while (ahead(at) === ahead(at + HOUR_MS)) at += HOUR_MS;
			found.push(wallTime(at, zone));
		}
		return [zone, found];
	})
);

const iso = (ms: number) => new Date(ms).toISOString();
const inLocale = (locale: string) => (text: string) =>
	sourceReader({ locale }).date!(text);
const halves = (ms: number) =>
	new Date(ms)
		.toLocaleString('en-US', {
			timeZone: 'UTC',
			...({ year: 'numeric', month: 'numeric', day: 'numeric' } as const),
			...({ hour: 'numeric', minute: '2-digit' } as const)
		})
		.replace(/\s([AP]M)/, ' $1');
const czech = (ms: number) => {
	const d = new Date(ms);
	return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.${d.getUTCFullYear()} ${iso(ms).slice(11, 16)}`;
};

interface Spelling {
	name: string;
	/** Writes a time on the file's clock. */
	write(ms: number): string | number;
	/** Reads a cell's text as its file's reader does. */
	read(text: string): unknown;
	order?: DayOrder;
}
const same = (text: string) => text;
const SPELLINGS: Spelling[] = [
	{ name: 'T', write: (ms) => iso(ms).slice(0, 16), read: same },
	{ name: 'seconds', write: (ms) => iso(ms).slice(0, 19), read: same },
	{
		name: 'space',
		write: (ms) => iso(ms).slice(0, 16).replace('T', ' '),
		read: same
	},
	{ name: 'fraction', write: (ms) => iso(ms).slice(0, 23), read: same },
	{ name: 'Z', write: (ms) => iso(ms), read: same },
	{
		name: '+02:00',
		write: (ms) => `${iso(ms).slice(0, 19)}+02:00`,
		read: same
	},
	{ name: '-0330', write: (ms) => `${iso(ms).slice(0, 16)}-0330`, read: same },
	{ name: 'milliseconds', write: (ms) => ms, read: Number },
	{ name: 'epoch seconds', write: (ms) => ms / 1000, read: Number },
	{ name: 'cs', write: czech, read: inLocale('cs'), order: 'dmy' },
	{ name: 'en-US', write: halves, read: inLocale('en-US'), order: 'mdy' }
];

describe('a time typed over a cell', () => {
	it('shows as typed afterwards, or is refused where nothing written so would', () => {
		const next = random(20261025);
		const pick = <T>(of: readonly T[]) => of[Math.floor(next() * of.length)];
		/** Gives a whole quarter of an hour, half of the times within three hours of a change in one of `zones`. */
		const time = (zones: readonly string[]) => {
			const near = pick(zones.map((z) => changes.get(z)!));
			const at =
				near.length && next() < 0.5
					? pick(near) + (next() * 6 - 3) * HOUR_MS
					: FROM + next() * (TO - FROM);
			return Math.floor(at / (15 * MINUTE_MS)) * 15 * MINUTE_MS;
		};
		const wrong: string[] = [];
		const count = { written: 0, refused: 0 };
		for (let i = 0; i < 20_000; i++) {
			const timeZone = pick(ZONES);
			const sourceZone = next() < 0.7 ? pick(ZONES) : undefined;
			const options: FieldOptions = { ...(sourceZone && { sourceZone }) };
			const spelling = pick(SPELLINGS);
			const shows = shownTimes('at', { timeZone }, options);
			const zones = [timeZone, sourceZone ?? timeZone];
			// Half of the cells are another row's, whose seconds an empty one doesn't take.
			const filling = next() < 0.5 ? { dayAlone: false } : undefined;
			const was = spelling.write(time(zones) + (filling ? 12_000 : 0));
			const wall = shows(typeof was === 'number' ? was : spelling.read(was))!;
			const typed = time(zones);
			const zoned = typeof was === 'number' || /Z|[+-]\d\d:?\d\d$/.test(was);
			// A zone typed with it says the moment, where the cell has a zone to go by.
			const offset = (zoned || sourceZone) && next() < 0.2 ? 330 : undefined;
			const wanted =
				offset === undefined
					? typed
					: wallTime(typed - offset * MINUTE_MS, timeZone);
			const text =
				iso(typed).slice(0, 16) + (offset === undefined ? '' : '+05:30');
			const edit = typedDay(
				was,
				iso(wall).slice(0, 10),
				'en-US',
				2026,
				spelling.order,
				{ wall, timeZone, sourceZone, filling }
			);
			const to = edit?.written(text);
			const got = to === undefined ? undefined : shows(spelling.read(to));
			const refused = edit?.refused!(text) === true;
			count[refused ? 'refused' : 'written']++;
			// Asks every time the file could hold within two days, the dumb way.
			const holds = () => {
				if (offset !== undefined) {
					const moment = typed - offset * MINUTE_MS;
					const reads = shownTimes('at', { timeZone: 'UTC' }, options);
					return near(
						typed,
						(ms) => reads(spelling.read(String(spelling.write(ms)))) === moment
					);
				}
				return near(
					typed,
					(ms) => shows(spelling.read(String(spelling.write(ms)))) === typed
				);
			};
			if (refused ? holds() : got !== wanted)
				wrong.push(
					`${spelling.name} ${was} from ${sourceZone} in ${timeZone}: ${text} gives ${to}, which shows ${got === undefined ? got : iso(got)}`
				);
		}
		expect(wrong.slice(0, 10)).toEqual([]);
		// Both happen, or the loop holds nothing.
		expect(count.refused).toBeGreaterThan(50);
		expect(count.written).toBeGreaterThan(15_000);
	});
});

/** Tells whether a quarter of an hour within two days of `ms` passes. */
function near(ms: number, passes: (at: number) => boolean): boolean {
	for (let at = ms - 2 * DAY_MS; at <= ms + 2 * DAY_MS; at += 15 * MINUTE_MS)
		if (passes(at)) return true;
	return false;
}
