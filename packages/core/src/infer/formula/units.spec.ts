import { describe, expect, it } from 'vitest';
import { resolveOptions, type AuiOptions } from '../aui';
import { EACH } from '../guards';
import { detectShape } from '../shape';
import { checkColumns, computeColumns, tryFormula } from './table';
import { FormulaFault, type FaultCode } from './values';
import { faultText } from './words';

const JOB = {
	id: 'A',
	team: 'x',
	wait: 4000,
	wait2: 1000,
	pause: 2,
	plain: 3,
	msPerSecond: 1000,
	size: 5,
	rate: 320,
	rateM: 1,
	pct: 15,
	frac: 0.15,
	bpv: 30,
	none: null,
	start: '2026-03-01T10:00:00Z',
	end: '2026-03-01T10:00:05Z',
	durationMs: 4000,
	pauseSeconds: 2,
	hours: 3,
	weightKg: 2,
	weightLb: 2,
	tempC: 20,
	tempF: 68,
	fileSize: 5_000_000,
	scaled: 4,
	epoch: 1_772_359_200,
	steps: [{ took: 1500 }, { took: 2500 }]
};

const OPTIONS: AuiOptions = {
	wait: { format: 'duration', sourceUnit: 'ms' },
	wait2: { format: 'duration', sourceUnit: 'ms' },
	pause: { format: 'duration', sourceUnit: 's' },
	size: { format: 'bytes' },
	rate: { sourceUnit: 'kbps' },
	rateM: { sourceUnit: 'Mbps' },
	pct: { format: 'percent', sourceUnit: 'percent' },
	frac: { format: 'percent', sourceUnit: 'fraction' },
	bpv: { sourceUnit: 'bp' },
	scaled: { sourceUnit: 's', multiplier: 1000 },
	epoch: { format: 'date', sourceUnit: 's' },
	'$[].steps[].took': { sourceUnit: 'ms' }
};

function table(options: AuiOptions) {
	const shape = detectShape([JOB, { ...JOB, id: 'B' }]);
	if (shape.kind !== 'table') throw new Error(shape.kind);
	return {
		...shape,
		optionsFor: (c: string, ...below: string[]) =>
			resolveOptions(options, [EACH, c, ...below])
	};
}

/** Gives what a formula gives for the job, or its message where it fails. */
function given(formula: string, options = OPTIONS): unknown {
	const { rows, columns, optionsFor } = table(options);
	const trial = tryFormula(rows, columns, formula, optionsFor);
	expect(trial.error).toBeUndefined();
	const [failure] = trial.failures;
	return failure
		? faultText(new FormulaFault(failure.code as FaultCode, failure.detail))
		: trial.values[0].value;
}

describe('two units in one formula', () => {
	it.each([
		['wait + pause', '“wait” is in ms and “pause” in s'],
		['wait - pause', '“wait” is in ms and “pause” in s'],
		['wait > pause', '“wait” is in ms and “pause” in s'],
		['wait == pause', '“wait” is in ms and “pause” in s'],
		['wait in [pause, 3]', '“wait” is in ms and “pause” in s'],
		['max(wait, pause)', '“wait” is in ms and “pause” in s'],
		['min(wait, pause)', '“wait” is in ms and “pause” in s'],
		['avg([wait, pause])', '“wait” is in ms and “pause” in s'],
		['firstOf(none, wait, pause)', '“wait” is in ms and “pause” in s'],
		["team == 'x' ? wait : pause", '“wait” is in ms and “pause” in s'],
		['wait + size', '“wait” is in ms and “size” in bytes'],
		['wait > size', '“wait” is in ms and “size” in bytes'],
		['rate + rateM', '“rate” is in kbps and “rateM” in Mbps'],
		['pct + frac', '“pct” is in percent and “frac” in fraction'],
		['pct + bpv', '“pct” is in percent and “bpv” in bp'],
		['weightKg + weightLb', '“weightKg” is in kg and “weightLb” in lb'],
		['tempC + tempF', '“tempC” is in °C and “tempF” in °F'],
		[
			'durationMs + pauseSeconds',
			'“durationMs” is in ms and “pauseSeconds” in s'
		],
		['wait * 2 + pause', '“wait * 2” is in ms and “pause” in s'],
		['round(wait) + pause', '“round(wait)” is in ms and “pause” in s'],
		['count(steps[took > row.pause])', '“took” is in ms and “row.pause” in s'],
		[
			'sum(steps[].took) + pause',
			'“sum(steps[].took)” is in ms and “pause” in s'
		]
	])('refuses %s', (formula, message) => {
		expect(given(formula)).toBe(message);
	});

	it.each([
		// One unit, or a column or a number that states none: nobody can know.
		['wait + wait2', 5000],
		['wait > wait2', true],
		['wait + plain', 4003],
		['wait + 500', 4500],
		['max(wait, 0)', 4000],
		['wait + none', null],
		["team == 'x' ? wait : null", 4000],
		// Products and quotients.
		['wait * wait2', 4_000_000],
		['wait * plain', 12_000],
		['wait / pause', 2000],
		['size / pause', 2.5],
		// Converted by hand, in the formula or by a column.
		['wait / 1000 + pause', 6],
		['wait / 100 / 10 + pause', 6],
		['wait + pause * 1000', 6000],
		['wait / msPerSecond + pause', 6],
		['wait * 1s / 1000 + pause * 1s', 6000]
	])('takes %s as written', (formula, value) => {
		expect(given(formula)).toBe(value);
	});
});

describe('the units of computed columns', () => {
	const computed = (compute: Record<string, string>, options = OPTIONS) => {
		const { rows, columns, optionsFor } = table(options);
		return computeColumns(rows, columns, compute, optionsFor);
	};

	it('refuses by what the column before counts in', () => {
		const run = computed({ twice: 'wait * 2', sum: 'twice + pause' });
		expect(run.problems.map((p) => [p.name, p.failed])).toEqual([['sum', 2]]);
	});

	it('refuses by a unit no option names', () => {
		const run = computed({ both: 'size + size', sum: 'both + wait' });
		expect(run.problems[0].example?.fault.detail).toMatchObject({
			left: 'bytes',
			right: 'ms'
		});
	});

	it('refuses nothing by a column that may have been converted by another', () => {
		const run = computed({
			seconds: 'wait / msPerSecond',
			sum: 'seconds + pause'
		});
		expect(run.problems).toEqual([]);
		expect(run.rows[0].cells.sum).toBe(6);
	});
});

describe('a check in another unit than its column', () => {
	it('fails instead of marking or filling every cell', () => {
		const { rows, columns, optionsFor } = table(OPTIONS);
		const run = checkColumns(
			rows,
			columns,
			{ weightLb: 'weightKg' },
			optionsFor
		);
		expect(run.checks.get('weightLb')!.differ.size).toBe(0);
		expect(run.problems.map((p) => faultText(p.example!.fault))).toEqual([
			'“weightLb” is in lb and “weightKg” in kg'
		]);
	});
});
