import { describe, expect, it } from 'vitest';
import { resolveOptions, type AuiOptions } from '../aui';
import { EACH } from '../guards';
import { detectShape } from '../shape';
import { formatValue } from '../values';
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
	elapsedNanos: 500,
	retentionInDays: 1,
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
	const shape = detectShape([{ ...JOB }, { ...JOB, id: 'B' }]);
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
		['wait + pause', 6000],
		['wait - pause', 2000],
		['wait > pause', true],
		['pause > wait2', true],
		['wait == pause * 2', true],
		['wait != pause * 2', false],
		['wait2 in [pause, 1]', false],
		['pause * 2 in [wait, wait2]', true],
		['max(wait, pause)', 4000],
		['min(wait, pause)', 2000],
		['avg([wait, pause])', 3000],
		['sum([wait, pause, wait2])', 7000],
		['firstOf(none, pause, wait)', 2000],
		["team == 'x' ? wait : pause", 4000],
		["team == 'y' ? wait : pause", 2000],
		["team == 'y' ? wait : 2s", 2000],
		['rate + rateM', 1320],
		['pct + frac', 30],
		['pct + bpv', 1530],
		['durationMs + pauseSeconds', 6000],
		['wait > hours', false],
		['wait * 2 + pause', 10_000],
		['round(wait) + pause', 6000],
		['wait + pause + hours', 10_806_000],
		['elapsedNanos + wait', 4_000_000.5],
		['retentionInDays + hours', 27],
		['count(steps[took > row.pause])', 1],
		['sum(steps[].took) + pause', 6000],
		// Temperatures compare and differ, but don't add up.
		['tempC == tempF', true],
		['max(tempC, tempF)', 20],
		['avg([tempC, tempF])', 20],
		['tempC - tempF', 0]
	])('converts in %s', (formula, value) => {
		expect(given(formula)).toBe(value);
	});

	it.each([
		['wait > 2s', true],
		['pause > 2s', false],
		['pause >= 2s', true],
		['wait == 4s', true],
		['wait != 4s', false],
		['wait in [4s, 9s]', true],
		['pause in [4s, 9s]', false],
		['durationMs > 2s', true],
		['wait + 2s', 6000],
		['2s - pause', 0],
		['max(wait, 5s)', 5000],
		['end - start > 2s', true],
		['end - start + wait', 9000],
		['end - start > wait', true],
		['end - start == wait2 * 5', true],
		['firstOf(none, end - start, pause)', 5000],
		['start + wait', '2026-03-01T10:00:04.000Z'],
		['end - pause', '2026-03-01T10:00:03.000Z'],
		['date(start) + retentionInDays', '2026-03-02']
	])('reads a span of time in %s', (formula, value) => {
		expect(given(formula)).toBe(value);
	});

	it.each([
		['wait + size', '“wait” is in ms and “size” in bytes'],
		['wait > size', '“wait” is in ms and “size” in bytes'],
		['wait == size', '“wait” is in ms and “size” in bytes'],
		['wait in [size, 3]', '“wait” is in ms and “size” in bytes'],
		['max(wait, size)', '“wait” is in ms and “size” in bytes'],
		['avg([wait, size])', '“wait” is in ms and “size” in bytes'],
		["team == 'x' ? wait : size", '“wait” is in ms and “size” in bytes'],
		['tempC + tempF', '“tempC” is in °C and “tempF” in °F'],
		['sum([tempC, tempF])', '“tempC” is in °C and “tempF” in °F'],
		// The cells show 4,000 s, and a formula reads 4.
		['scaled + wait', '“scaled” is in s and “wait” in ms']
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
		['wait / wait2', 4],
		['wait / pause', 2000],
		['size / pause', 2.5],
		['(end - start) / wait', 1.25],
		// Converted by hand, in the formula or by a column.
		['wait / 1000', 4],
		['pause * 1000', 2000],
		['frac * 100', 15],
		['wait / 1000 + pause', 6],
		['wait / 100 / 10 + pause', 6],
		['wait + pause * 1000', 6000],
		['wait / msPerSecond + pause', 6],
		['wait * 1s / 1000 + pause * 1s', 6000],
		// Moments as numbers.
		['epoch - epoch', 0],
		['round(wait, 0)', 4000],
		['wait > 1000', true]
	])('takes %s as written', (formula, value) => {
		expect(given(formula)).toBe(value);
	});

	it('takes no number of a moment for a span', () => {
		expect(given('epoch > 2s')).toMatch(/^Can't use >/);
	});

	it('adds no noise by converting', () => {
		const options = {
			...OPTIONS,
			plain: { sourceUnit: 'h' },
			wait: { sourceUnit: 'ms' }
		} satisfies AuiOptions;
		const { rows, columns, optionsFor } = table(options);
		for (const r of rows)
			Object.assign(r.cells, { plain: 8.2, wait: 29_520_000 });
		const trial = tryFormula(rows, columns, 'plain == wait', optionsFor);
		expect(trial.values[0].value).toBe(true);
	});

	it.each([
		['wait + pause', 'ms'],
		['weightLb + weightKg', 'kilogram'],
		['durationMs + pauseSeconds', 'ms'],
		['pct + bpv', 'bp'],
		['fileSize + size', 'bytes'],
		['weightKg + weightKg', 'kilogram'],
		['retentionInDays + retentionInDays', 'd'],
		['end - start', 'ms'],
		['wait / 1000', undefined],
		['wait + 500', undefined],
		['hours * plain', undefined],
		['wait > pause', undefined]
	])('names the unit of %s', (formula, unit) => {
		const { rows, columns, optionsFor } = table(OPTIONS);
		expect(tryFormula(rows, columns, formula, optionsFor).unit).toBe(unit);
	});
});

describe('units a heading states in brackets', () => {
	const jobs = [
		{
			'Wait (ms)': 4000,
			'Pause [s]': 2,
			'Temp (°C)': 20,
			'Temp (°F)': 68
		},
		{
			'Wait (ms)': 1000,
			'Pause [s]': 3,
			'Temp (°C)': 20,
			'Temp (°F)': 68
		}
	];
	const tried = (formula: string) => {
		const shape = detectShape(jobs);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		return tryFormula(shape.rows, shape.columns, formula, () => undefined);
	};
	it('convert, as those of a name do', () => {
		const { values } = tried('`Wait (ms)` + `Pause [s]`');
		expect(values.map((v) => v.value)).toEqual([6000, 4000]);
	});
	it('are refused where no exact factor is known', () => {
		expect(tried('`Temp (°C)` + `Temp (°F)`').failures).toHaveLength(2);
	});
});

describe('weights and lengths in a formula', () => {
	const BOX = {
		box_kg: 5,
		bag_lb: 7,
		weight_g: 500,
		way_km: 2,
		width_m: 50
	};
	const columnOf = (formula: string) => {
		const shape = detectShape([BOX, { ...BOX }]);
		if (shape.kind !== 'table') throw new Error(shape.kind);
		const { rows, columns } = shape;
		const done = computeColumns(rows, columns, { x: formula }, () => undefined);
		const { x } = done.rows[0].cells;
		return formatValue(
			'x',
			x,
			{},
			{ locale: 'en-US' },
			done.types.get('x')!.options
		).text;
	};
	it.each([
		['box_kg + bag_lb', '8.18 kg'],
		['bag_lb + box_kg', '8.18 kg'],
		['box_kg + weight_g', '5,500 g'],
		['way_km - width_m', '1,950 m'],
		['box_kg + box_kg', '10 kg'],
		['max(box_kg, bag_lb)', '5 kg']
	])('%s shows as %s', (formula, text) => {
		expect(columnOf(formula)).toBe(text);
	});
	it('leaves one converted by hand alone', () => {
		expect(columnOf('box_kg * 1000 + weight_g')).toBe('5,500');
	});
});

describe('the units of computed columns', () => {
	const computed = (
		compute: Record<string, string>,
		own: AuiOptions = {},
		job = {}
	) => {
		const { rows, columns, optionsFor } = table({ ...OPTIONS, ...own });
		Object.assign(rows[0].cells, job);
		const run = computeColumns(rows, columns, compute, optionsFor);
		return { ...run, cells: run.rows[0].cells };
	};

	it.each<[string, unknown]>([
		['wait + pause', 6],
		['wait * 2', 8],
		['end - start', 5],
		['end - start + wait', 9],
		// Converted by hand: the option says what the number counts in already.
		['wait / 1000', 4],
		['(end - start) / 1000', 5],
		['wait / msPerSecond', 4]
	])('gives %s in the column’s own unit', (formula, value) => {
		const run = computed({ c: formula }, { c: { sourceUnit: 's' } });
		expect(run.cells.c).toBe(value);
		expect(run.types.get('c')?.counted?.unit).toBe('s');
		expect(run.types.get('c')?.kind).toBe('number');
	});

	it('reads a column held in its own unit in it', () => {
		const run = computed(
			{ c: 'end - start', d: 'c + wait', e: 'c > 4s' },
			{ c: { sourceUnit: 's' } }
		);
		expect(run.problems).toEqual([]);
		expect(run.cells).toMatchObject({ c: 5, d: 9000, e: true });
	});

	it('refuses by a unit no option names', () => {
		const run = computed({ both: 'size + size', sum: 'both + wait' });
		expect(run.problems[0].example?.fault.detail).toMatchObject({
			left: 'bytes',
			right: 'ms'
		});
	});

	it('takes a column that another may have converted as written', () => {
		const run = computed({
			seconds: 'wait / msPerSecond',
			sum: 'seconds + pause'
		});
		expect(run.problems).toEqual([]);
		expect(run.cells.sum).toBe(6);
	});

	it('gives every item a span where only some have the dates', () => {
		const run = computed(
			{ c: 'firstOf(end - start, pause)' },
			{},
			{ end: null }
		);
		expect([run.cells.c, run.types.get('c')?.kind]).toEqual([2000, 'duration']);
	});

	it('gives no item a value where only the masked text is there', () => {
		const run = computed({ c: 'wait + pause' }, {}, { wait: '••••' });
		expect(run.cells.c).toBeUndefined();
	});
});

describe('a check in another unit than its column', () => {
	const check = (column: string, formula: string, cell?: unknown) => {
		const { rows, columns, optionsFor } = table(OPTIONS);
		if (cell !== undefined) rows[0].cells[column] = cell;
		return checkColumns(rows, columns, { [column]: formula }, optionsFor);
	};

	it('holds and fills the column in its own unit', () => {
		const run = check('pause', 'end - start', null);
		expect(run.rows[0].cells.pause).toBe(5);
		expect([...run.checks.get('pause')!.differ.values()]).toEqual([5]);
		expect(check('wait', 'pause * 2').checks.get('wait')!.differ.size).toBe(0);
		expect(
			check('pause', '(end - start) / 2500').checks.get('pause')!.differ.size
		).toBe(2);
	});

	it('fails where no exact factor is known, instead of marking every cell', () => {
		const run = check('weightKg', 'tempC');
		expect(run.checks.get('weightKg')!.differ.size).toBe(0);
		expect(run.problems.map((p) => faultText(p.example!.fault))).toEqual([
			'“weightKg” is in kg and “tempC” in °C'
		]);
	});
});
