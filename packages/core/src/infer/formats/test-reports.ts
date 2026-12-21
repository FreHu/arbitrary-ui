// Reads a test run's results as a test report, with no aui file: JUnit XML, Vitest and Jest JSON,
// CTRF and TRX. The run's counts come first, then one table of its tests, failures first with their
// message on a line under them, then the slowest, each duration as a bar. Only options: the
// document stays as written, and an aui file beside it wins.
import { isPlainObject } from '../guards';
import type { AuiOptions, FieldOptions } from '../aui';
import { columnKey } from '../shape';
import { t } from '../../i18n/language.svelte';

type Row = Record<string, unknown>;

const keys = (...names: string[]) => names.map(columnKey);

/** Sorts a table of tests: failures first (`error` and `failed` sort before `passed`), then the slowest. */
const failuresFirst = (duration: string): FieldOptions['sort'] => [
	{ by: columnKey('status'), dir: 'asc' },
	{ by: columnKey(duration), dir: 'desc' }
];

/** Shows a test's status as a chip, a failure in red. */
const STATUS: FieldOptions = {
	format: 'chip',
	tones: {
		failed: 'bad',
		error: 'bad',
		passed: 'good',
		skipped: 'warn',
		pending: 'warn',
		todo: 'neutral',
		other: 'neutral'
	}
};

/** Shows a test's duration in `unit` as a bar, totalled under its column. */
const timing = (unit: 's' | 'ms'): FieldOptions => ({
	sourceUnit: unit,
	scale: 'bar',
	aggregate: 'sum'
});

const hidden: FieldOptions = { hidden: true };

/** Shows what a failure said on a line under its test. */
const failureColumn = (): FieldOptions => ({
	label: t('testReport.failure'),
	detail: true
});

/**
 * Keeps a failure's stack trace out of sight until shown from the column list, then on a line of its
 * own: a line under each failed test shows in full, and traces run long.
 */
const traceColumn = (): FieldOptions => ({
	label: t('testReport.trace'),
	detail: true,
	hidden: true
});

/** Decides whether a value is a Jest or Vitest JSON report (`--json`, `--reporter=json`), which share one shape. */
const isJestJson = (v: Row) =>
	typeof v.numTotalTests === 'number'
	&& Array.isArray(v.testResults)
	&& v.testResults.every(
		(f) => isPlainObject(f) && Array.isArray(f.assertionResults)
	);

/** Hides a count of the run's while it is 0: suites, snapshots and to-dos say little then. */
const hiddenWhileZero = (v: Row, key: string): FieldOptions | undefined =>
	v[key] === 0 || v[key] === undefined ? hidden : undefined;

/**
 * Tells whether a test file failed before any test ran: it failed to load or threw at its top. It has
 * no tests, so a table of tests would drop it and the run would read green.
 */
const brokeEmpty = (f: unknown) =>
	isPlainObject(f)
	&& f.status === 'failed'
	&& Array.isArray(f.assertionResults)
	&& f.assertionResults.length === 0;

function jestOptions(v: Row): AuiOptions {
	const counts: AuiOptions = {
		'$.numTotalTests': { label: t('testReport.tests') },
		'$.numPassedTests': { label: t('testReport.passed') },
		'$.numFailedTests': { label: t('testReport.failed') },
		'$.numPendingTests': { label: t('testReport.skipped') },
		'$.numFailedTestSuites': hiddenWhileZero(v, 'numFailedTestSuites') ?? {
			label: t('testReport.filesFailed')
		},
		'$.snapshot': hidden,
		'$.coverageMap': hidden
	};
	for (const key of [
		'numTodoTests',
		'numTotalTestSuites',
		'numPassedTestSuites',
		'numPendingTestSuites',
		'numRuntimeErrorTestSuites'
	])
		counts[`$.${key}`] = hidden;
	const columns: AuiOptions = {
		'$.testResults[*].testResults': { label: t('testReport.file') },
		fullName: { label: t('testReport.test') },
		status: { ...STATUS, label: t('testReport.status') },
		duration: timing('ms'),
		failureMessages: failureColumn()
	};
	// A file that broke before its tests ran leads, with its message, each file's tests nested under it.
	if ((v.testResults as unknown[]).some(brokeEmpty))
		return {
			...counts,
			...columns,
			'$.testResults': {
				label: t('testReport.files'),
				columns: keys('status', 'name', 'message', 'assertionResults'),
				sort: [{ by: columnKey('status'), dir: 'asc' }]
			},
			'$.testResults[*].name': { label: t('testReport.file') },
			'$.testResults[*].message': {
				label: t('testReport.failure'),
				detail: true
			},
			'$.testResults[*].assertionResults': {
				label: t('testReport.tests'),
				sort: failuresFirst('duration')
			}
		};
	return {
		...counts,
		...columns,
		'$.testResults': {
			label: t('testReport.tests'),
			unnest: ['assertionResults'],
			columns: keys(
				'status',
				'testResults',
				'fullName',
				'duration',
				'failureMessages'
			),
			sort: failuresFirst('duration')
		}
	};
}

/** Decides whether a value is a CTRF report: it names its format (`reportFormat: "CTRF"`). */
const isCtrf = (v: Row) =>
	v.reportFormat === 'CTRF'
	&& isPlainObject(v.results)
	&& Array.isArray(v.results.tests);

function ctrfOptions(v: Row): AuiOptions {
	const tests = ((v.results as Row).tests as unknown[]).filter(isPlainObject);
	const has = (field: string) => tests.some((r) => r[field] !== undefined);
	// Only columns some test has: CTRF's smallest report has a name, a status and a duration.
	const shown = [
		'status',
		'name',
		'suite',
		'filePath',
		'duration',
		'message',
		'trace'
	].filter((c) => c === 'status' || has(c));
	return {
		'$.results.summary.tests': { label: t('testReport.tests') },
		'$.results.summary.passed': { label: t('testReport.passed') },
		'$.results.summary.failed': { label: t('testReport.failed') },
		'$.results.summary.skipped': { label: t('testReport.skipped') },
		'$.results.summary.duration': { sourceUnit: 'ms' },
		'$.results.summary.start': { format: 'date' },
		'$.results.summary.stop': { format: 'date' },
		// Extensions a tool or a team adds, which CTRF leaves to them.
		'$.extra': hidden,
		'$.results.extra': hidden,
		'$.results.tool.extra': hidden,
		'$.results.tests': {
			label: t('testReport.tests'),
			columns: keys(...shown),
			sort: failuresFirst('duration')
		},
		'$.results.tests[*].status': {
			...STATUS,
			label: t('testReport.status')
		},
		'$.results.tests[*].name': { label: t('testReport.test') },
		'$.results.tests[*].filePath': { label: t('testReport.file') },
		'$.results.tests[*].duration': timing('ms'),
		'$.results.tests[*].message': failureColumn(),
		'$.results.tests[*].trace': traceColumn()
	};
}

/**
 * Works out a JUnit test case's status from what it holds: a `failure`, an `error` or a `skipped`
 * element, each possibly empty (`<skipped/>` reads as null), else it passed.
 */
const JUNIT_STATUS =
	"has(row, 'failure') ? 'failed' : has(row, 'error') ? 'error' : has(row, 'skipped') ? 'skipped' : 'passed'";

/** Lists the elements that say why a JUnit test case didn't pass, as they are tried for its message. */
const BROKE = ['failure', 'error'] as const;

/**
 * Writes a formula over the elements `held` that say why a test didn't pass: what `read` gives of
 * the first one a test case has, else nothing. Names only elements the report holds, so it reads no
 * field the table lacks.
 */
const firstBroke = (
	held: readonly string[],
	read: (element: string) => string
) =>
	held.reduceRight(
		(rest, e) => `has(row, '${e}') ? (${read(e)}) : ${rest}`,
		'null'
	);

/**
 * Reads what a failure says: its `message`, else its text. One with no attributes is its text.
 * `withText` when some failure in the report has text beside its attributes.
 */
function messageOf(e: string, withText: boolean): string {
	const message = `${e}.\`@message\``;
	const said = withText ? `firstOf(${message}, ${e}.\`#text\`)` : message;
	return `kindOf(${e}) == 'record' ? ${said} : ${e}`;
}

/** Reads a failure's text beside its attributes: the stack trace most runners write there. */
const traceOf = (e: string) =>
	`kindOf(${e}) == 'record' ? ${e}.\`#text\` : null`;

/** Tells whether any test case's `field` differs from its suite's name: pytest writes every test into one suite. */
const classnameSays = (suites: Row[]) =>
	suites.some((s) =>
		casesOf(s).some(
			(c) => c['@classname'] !== undefined && c['@classname'] !== s['@name']
		)
	);

/** Gives the options of a JUnit table of test cases, under the suites when `unnest` names them. */
function junitCases(unnested: boolean, suites: Row[]): FieldOptions {
	const cases = suites.flatMap(casesOf);
	const held = BROKE.filter((e) => cases.some((c) => Object.hasOwn(c, e)));
	const withText = (e: string) =>
		cases.some((c) => isPlainObject(c[e]) && c[e]['#text'] !== undefined);
	const traced = held.filter(withText);
	return {
		label: t('testReport.tests'),
		...(unnested && { unnest: ['testcase'], title: '@name' }),
		compute: {
			[columnKey('status')]: JUNIT_STATUS,
			...(held.length && {
				[columnKey('message')]: firstBroke(held, (e) =>
					messageOf(e, withText(e))
				)
			}),
			...(traced.length && {
				[columnKey('trace')]: firstBroke(traced, traceOf)
			})
		},
		columns: keys(
			'status',
			...(unnested ? ['testsuite'] : []),
			...(classnameSays(suites) ? ['@classname'] : []),
			'@name',
			'@time',
			...(held.length ? ['message'] : []),
			...(traced.length ? ['trace'] : [])
		),
		sort: failuresFirst('@time')
	};
}

/** Lists a suite's test cases: XML reads `testcase` as a list always (xml-formats.ts), one or none too. */
const casesOf = (suite: Row): Row[] =>
	[suite.testcase ?? []].flat().filter(isPlainObject);

/** Lists a JUnit file's suites: `<testsuites>` holds a list, a root `<testsuite>` is one. */
const isSuite = (s: unknown): s is Row => isPlainObject(s);

/**
 * Returns a JUnit XML report's options, read as XML reads it: `<testsuites>` holding suites, or one
 * `<testsuite>` at the root. Undefined for other XML, and for suites nested in suites: their test
 * cases sit at more than one depth, and a table along one depth would drop the rest unsaid.
 */
function junitOptions(v: Row): AuiOptions | undefined {
	// `<testsuites>` holds a list of suites; a root `<testsuite>` is the one suite.
	const listed = isPlainObject(v.testsuites);
	if (!listed && !isPlainObject(v.testsuite)) return undefined;
	const suites = (
		listed ? [(v.testsuites as Row).testsuite ?? []].flat() : [v.testsuite]
	).filter(isSuite);
	if (suites.length === 0 || suites.some((s) => s.testsuite !== undefined))
		return undefined;
	if (!suites.some((s) => casesOf(s).length > 0)) return undefined;
	const table = listed ? '$.testsuites.testsuite' : '$.testsuite.testcase';
	return {
		// Computed columns by path: a bare name reaches only fields the file holds, as an embed roots it.
		[`${table}[*].status`]: { ...STATUS, label: t('testReport.status') },
		[`${table}[*].testsuite`]: { label: t('testReport.suite') },
		// A test's name, not the run's or a suite's.
		[`${table}[*]['@name']`]: { label: t('testReport.test') },
		'@classname': { label: t('testReport.suite') },
		'@time': timing('s'),
		[`${table}[*].message`]: failureColumn(),
		[`${table}[*].trace`]: traceColumn(),
		'@tests': { label: t('testReport.tests') },
		'@failures': { label: t('testReport.failed') },
		'@errors': { label: t('testReport.errors') },
		'@skipped': { label: t('testReport.skipped') },
		// The machine it ran on: its name, and Java's system properties (Surefire), home folder among them.
		'@hostname': hidden,
		properties: hidden,
		[table]: junitCases(listed, suites)
	};
}

/** Decides whether a value is Visual Studio's test results (TRX): a `TestRun` with its results. */
const isTrx = (v: Row) =>
	isPlainObject(v.TestRun)
	&& isPlainObject(v.TestRun.Results)
	&& v.TestRun.Results.UnitTestResult !== undefined;

/** Turns a TRX outcome into the statuses the other formats write: `NotExecuted` is a skip. */
const TRX_STATUS =
	"`@outcome` == 'Passed' ? 'passed' : `@outcome` == 'Failed' ? 'failed' : `@outcome` == 'NotExecuted' ? 'skipped' : lower(`@outcome`)";

function trxOptions(v: Row): AuiOptions {
	const results = [
		(v.TestRun as { Results: Row }).Results.UnitTestResult
	].flat();
	const told = (field: string) =>
		results.some(
			(r) =>
				isPlainObject(r)
				&& isPlainObject(r.Output)
				&& isPlainObject(r.Output.ErrorInfo)
				&& r.Output.ErrorInfo[field] !== undefined
		);
	const message = told('Message');
	const trace = told('StackTrace');
	return {
		'$.TestRun.Results.UnitTestResult': {
			label: t('testReport.tests'),
			compute: {
				[columnKey('status')]: TRX_STATUS,
				...(message && {
					[columnKey('message')]: 'Output.ErrorInfo.Message'
				}),
				...(trace && {
					[columnKey('trace')]: 'Output.ErrorInfo.StackTrace'
				})
			},
			columns: keys(
				'status',
				'@testName',
				'@duration',
				...(message ? ['message'] : []),
				...(trace ? ['trace'] : [])
			),
			sort: failuresFirst('@duration')
		},
		['$.TestRun.Results.UnitTestResult[*].status']: {
			...STATUS,
			label: t('testReport.status')
		},
		'@testName': { label: t('testReport.test') },
		'@duration': { scale: 'bar', aggregate: 'sum' },
		['$.TestRun.Results.UnitTestResult[*].message']: failureColumn(),
		['$.TestRun.Results.UnitTestResult[*].trace']: traceColumn(),
		'$.TestRun.ResultSummary.Counters': {
			label: t('testReport.tests')
		},
		// The machine and account it ran under, and the lists that only cross-reference the results.
		'@computerName': hidden,
		'@runUser': hidden,
		'$.TestRun.TestSettings': hidden,
		'$.TestRun.TestDefinitions': hidden,
		'$.TestRun.TestEntries': hidden,
		'$.TestRun.TestLists': hidden
	};
}

/**
 * Returns the options a test report states by its shape: JUnit XML, Jest or Vitest JSON, CTRF, TRX.
 * Empty for any other value.
 */
export function testReportOptions(value: unknown): AuiOptions {
	if (!isPlainObject(value)) return {};
	if (isCtrf(value)) return ctrfOptions(value);
	if (isJestJson(value)) return jestOptions(value);
	if (isTrx(value)) return trxOptions(value);
	return junitOptions(value) ?? {};
}
