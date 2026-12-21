import { describe, expect, it } from 'vitest';
import type { AuiOptions } from '../aui';
import { compileFormula } from '../formula/compile';
import { asData } from '../formula/values';
import { parseResponse } from '../wire';
import { testReportOptions } from './test-reports';

/** Gives the options a report's text states, as the page reads them. */
const stated = (text: string, name: string): AuiOptions =>
	parseResponse(text, name).comments ?? {};

/** Works out a formula the options compute, for one test case as XML reads it. */
function computed(formula: string, testcase: Record<string, unknown>) {
	const f = compileFormula(formula);
	if ('error' in f) throw new Error(`${formula}: ${f.error.code}`);
	return asData(f.run(testcase));
}

// As Vitest's junit reporter writes it, cut down: one suite per file, a failure with its message and
// its text, a skipped test as an empty element.
const junit = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="4" failures="1" errors="1" time="0.04">
  <testsuite name="src/cart.spec.ts" tests="3" failures="1" errors="0" skipped="1" time="0.03">
    <testcase classname="src/cart.spec.ts" name="cart &gt; adds an item" time="0.001"></testcase>
    <testcase classname="src/cart.spec.ts" name="cart &gt; totals with tax" time="0.0035">
      <failure message="expected 121 to be 120" type="AssertionError">AssertionError: expected 121 to be 120
 ❯ src/cart.spec.ts:8:26</failure>
    </testcase>
    <testcase classname="src/cart.spec.ts" name="cart &gt; applies a coupon" time="0">
      <skipped/>
    </testcase>
  </testsuite>
  <testsuite name="src/pay.spec.ts" tests="1" failures="0" errors="1" time="0.01">
    <testcase classname="src/pay.spec.ts" name="pay &gt; charges" time="0.01">
      <error message="Connection refused" type="Error"/>
    </testcase>
  </testsuite>
</testsuites>`;

describe('testReportOptions', () => {
	it('reads JUnit XML as one table of its tests, failures first', () => {
		const options = stated(junit, 'results.xml');
		const table = options['$.testsuites.testsuite'];
		expect(table?.unnest).toEqual(['testcase']);
		expect(table?.sort).toEqual([
			{ by: 'status', dir: 'asc' },
			{ by: '@time', dir: 'desc' }
		]);
		expect(options['@time']?.sourceUnit).toBe('s');
		const value = parseResponse(junit, 'results.xml').value as {
			testsuites: { testsuite: { testcase: Record<string, unknown>[] }[] };
		};
		const cases = value.testsuites.testsuite.flatMap((s) =>
			[s.testcase].flat()
		);
		const status = table?.compute?.status as string;
		const message = table?.compute?.message as string;
		expect(cases.map((c) => computed(status, c))).toEqual([
			'passed',
			'failed',
			'skipped',
			'error'
		]);
		// The message under the test; the stack trace under it, closed.
		expect(cases.map((c) => computed(message, c))).toEqual([
			null,
			'expected 121 to be 120',
			null,
			'Connection refused'
		]);
		expect(computed(table?.compute?.trace as string, cases[1])).toBe(
			'AssertionError: expected 121 to be 120\n ❯ src/cart.spec.ts:8:26'
		);
		expect(options['$.testsuites.testsuite[*].trace']).toMatchObject({
			detail: 'closed'
		});
		expect(options['$.testsuites.testsuite[*].trace']?.hidden).toBeUndefined();
		// Vitest names each test case's class after its file, as the suite is: nothing to add.
		expect(table?.columns).toEqual([
			'status',
			'testsuite',
			'@name',
			'@time',
			'message',
			'trace'
		]);
		expect(options['@hostname']?.hidden).toBe(true);
		// A computed column's options go by path: an embed roots a bare name only where the file holds it.
		for (const column of ['status', 'message', 'trace'])
			expect(Object.keys(options)).not.toContain(column);
	});

	it('reads one suite at the root, with each test’s module where the suite doesn’t name it', () => {
		// pytest writes every test into one suite named pytest; the class names the module.
		const options = stated(
			`<testsuites><testsuite name="pytest" tests="2"><testcase classname="tests.test_cart" name="test_total" time="0.2"/><testcase classname="tests.test_pay" name="test_charge" time="0.1"/></testsuite></testsuites>`,
			'junit.xml'
		);
		expect(options['$.testsuites.testsuite']?.columns).toEqual([
			'status',
			'testsuite',
			'@classname',
			'@name',
			'@time'
		]);
		const root = stated(
			`<testsuite name="Surefire" tests="1"><properties><property name="user.home" value="/home/me"/></properties><testcase classname="Surefire" name="ok" time="0.2"/></testsuite>`,
			'TEST-Surefire.xml'
		);
		const table = root['$.testsuite.testcase'];
		expect(table?.columns).toEqual(['status', '@name', '@time']);
		expect(Object.keys(table?.compute ?? {})).toEqual(['status']);
		expect(root.properties?.hidden).toBe(true);
	});

	it('states nothing for suites nested in suites, rather than drop the deeper tests', () => {
		expect(
			stated(
				`<testsuites><testsuite name="a"><testcase name="x" time="1"/><testsuite name="a.b"><testcase name="y" time="1"/></testsuite></testsuite></testsuites>`,
				'junit.xml'
			)
		).toEqual({});
	});

	it('reads TRX, its outcomes as the other formats’ statuses', () => {
		const trx = `<?xml version="1.0" encoding="utf-8"?>
<TestRun name="run" runUser="AGENT\\ci" xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010">
  <Results>
    <UnitTestResult testName="Totals.Rounds" computerName="AGENT" duration="00:00:00.0008161" outcome="Failed">
      <Output><ErrorInfo><Message>Values differ</Message><StackTrace>at Totals.Rounds() in Totals.cs:line 32</StackTrace></ErrorInfo></Output>
    </UnitTestResult>
    <UnitTestResult testName="Totals.Adds" computerName="AGENT" duration="00:00:00.0058762" outcome="Passed"/>
    <UnitTestResult testName="Totals.Credit" computerName="AGENT" duration="00:00:00.0010000" outcome="NotExecuted"/>
  </Results>
</TestRun>`;
		const options = stated(trx, 'run.trx');
		const table = options['$.TestRun.Results.UnitTestResult'];
		const value = parseResponse(trx, 'run.trx').value as {
			TestRun: { Results: { UnitTestResult: Record<string, unknown>[] } };
		};
		const status = table?.compute?.status as string;
		expect(
			value.TestRun.Results.UnitTestResult.map((r) => computed(status, r))
		).toEqual(['failed', 'passed', 'skipped']);
		expect(table?.columns).toEqual([
			'status',
			'@testName',
			'@duration',
			'message',
			'trace'
		]);
		expect(
			computed(
				table?.compute?.message as string,
				value.TestRun.Results.UnitTestResult[0]
			)
		).toBe('Values differ');
		expect(options['$.TestRun.Results.UnitTestResult[*].trace']?.detail).toBe(
			'closed'
		);
		expect(options['@computerName']?.hidden).toBe(true);
	});

	it('leads with a Jest or Vitest file that failed before its tests ran, rather than read green', () => {
		const run = {
			numTotalTests: 1,
			numFailedTests: 0,
			numFailedTestSuites: 1,
			testResults: [
				{
					name: 'src/broken.spec.ts',
					status: 'failed',
					message: "Cannot find module './cart'",
					assertionResults: []
				},
				{
					name: 'src/ok.spec.ts',
					status: 'passed',
					message: '',
					assertionResults: [
						{
							fullName: 'ok',
							status: 'passed',
							duration: 1,
							failureMessages: []
						}
					]
				}
			]
		};
		const options = testReportOptions(run);
		expect(options['$.testResults']?.unnest).toBeUndefined();
		expect(options['$.testResults[*].message']?.detail).toBe(true);
		expect(options['$.numFailedTestSuites']?.hidden).toBeUndefined();
	});

	it('reads Vitest and Jest JSON along each file’s tests', () => {
		const vitest = {
			numTotalTests: 2,
			numFailedTests: 1,
			testResults: [
				{
					name: 'src/cart.spec.ts',
					status: 'failed',
					assertionResults: [
						{
							fullName: 'cart totals',
							status: 'failed',
							duration: 3.5,
							failureMessages: ['x']
						},
						{
							fullName: 'cart adds',
							status: 'passed',
							duration: 1,
							failureMessages: []
						}
					]
				}
			]
		};
		const options = testReportOptions(vitest);
		expect(options['$.testResults']?.unnest).toEqual(['assertionResults']);
		expect(options.failureMessages?.detail).toBe(true);
		expect(options.duration?.sourceUnit).toBe('ms');
	});

	it('reads CTRF by the format it names', () => {
		const ctrf = {
			reportFormat: 'CTRF',
			specVersion: '0.2.0',
			results: {
				tool: { name: 'example-runner' },
				summary: {
					tests: 1,
					passed: 1,
					failed: 0,
					start: 1609459200000,
					stop: 1609459201000
				},
				tests: [{ name: 'should pass', status: 'passed', duration: 100 }]
			}
		};
		const options = stated(JSON.stringify(ctrf), 'ctrf-report.json');
		expect(options['$.results.tests']?.sort?.[0]).toEqual({
			by: 'status',
			dir: 'asc'
		});
		expect(options['$.results.tests[*].trace']?.detail).toBe('closed');
		// A test with no message names no column: CTRF's minimal report has none.
		expect(options['$.results.tests']?.columns).toEqual([
			'status',
			'name',
			'duration'
		]);
	});

	it.each([
		['a list of results', [{ status: 'passed' }]],
		['an object with testResults but no counts', { testResults: [] }],
		['XML that isn’t JUnit', { rss: { channel: {} } }],
		[
			'a report format other than CTRF',
			{ reportFormat: 'other', results: { tests: [] } }
		]
	])('states nothing for %s', (_, value) => {
		expect(testReportOptions(value)).toEqual({});
	});
});
