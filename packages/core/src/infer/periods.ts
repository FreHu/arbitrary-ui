// ISO 8601 months (`2024-03`) and weeks (`2024-W10`): dates that name a whole period.

export type Period =
	| { unit: 'month'; start: Date }
	| { unit: 'week'; start: Date; year: number; week: number };

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const WEEK = /^(\d{4})-?W(0[1-9]|[1-4]\d|5[0-3])$/;
const DAY = 86_400_000;

export function parsePeriod(s: string): Period | undefined {
	const m = MONTH.exec(s);
	if (m)
		return {
			unit: 'month',
			start: new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1))
		};
	const w = WEEK.exec(s);
	if (!w) return undefined;
	const year = Number(w[1]);
	const week = Number(w[2]);
	// Week 1 is the one with January 4th in it; weeks start on Monday.
	const jan4 = Date.UTC(year, 0, 4);
	const monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY;
	const start = new Date(monday + (week - 1) * 7 * DAY);
	// Week 53 exists only in years that have it.
	if (week === 53 && parsePeriod(`${year + 1}-W01`)!.start <= start)
		return undefined;
	return {
		unit: 'week',
		start,
		year,
		week
	};
}

/** The period's last day. */
export function periodEnd(p: Period): Date {
	if (p.unit === 'week') return new Date(p.start.getTime() + 6 * DAY);
	const s = p.start;
	return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0));
}
