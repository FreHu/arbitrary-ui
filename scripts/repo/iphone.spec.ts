import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { driverMissesIos, pickIphone } from '../iphone/simulator.ts';
import { summary } from '../iphone/summary.ts';
import { outcomeOf, UI_TESTS } from '../iphone/ui-tests.ts';
import { repoRoot } from '../lib/run.ts';

describe('the iPhone check', () => {
	it('picks the plain iPhone with the newest iOS', () => {
		const phone = (name: string) => ({ name, udid: `id of ${name}` });
		const runtime = 'com.apple.CoreSimulator.SimRuntime';
		expect(
			pickIphone({
				devices: {
					[`${runtime}.iOS-26-2`]: [phone('iPhone 18')],
					[`${runtime}.iOS-26-10`]: [
						phone('iPad mini'),
						phone('iPhone 17 Pro'),
						phone('iPhone 9'),
						phone('iPhone 17')
					],
					[`${runtime}.watchOS-27-0`]: [phone('Apple Watch')]
				}
			})
		).toEqual({ udid: 'id of iPhone 17', name: 'iPhone 17', ios: '26.10' });
	});

	it('excuses a missing session only where safaridriver sees no iOS 27', () => {
		const none = new Error('Could not find any session hosts that match');
		expect(driverMissesIos('27.2', none)).toBe(true);
		expect(driverMissesIos('26.5', none)).toBe(false);
		expect(driverMissesIos('27.2', new Error('timed out'))).toBe(false);
	});

	it("reads each test's end from xcodebuild's log", () => {
		const log = [
			"Test Case '-[PhoneTests.PhoneTests testA]' passed (3.1 seconds).",
			'/x/PhoneTests.swift:9: error: -[PhoneTests.PhoneTests testB] : XCTAssertTrue failed - the table shows',
			"Test Case '-[PhoneTests.PhoneTests testB]' failed (61.0 seconds).",
			"Test Case '-[PhoneTests.PhoneTests testC]' skipped (0.2 seconds).",
			"Test Case '-[PhoneTests.PhoneTests testD]' started."
		].join('\n');
		expect(outcomeOf('testA', log)).toEqual({ outcome: 'passed' });
		expect(outcomeOf('testB', log)).toEqual({
			outcome: 'failed',
			note: 'XCTAssertTrue failed - the table shows'
		});
		expect(outcomeOf('testC', log)).toEqual({ outcome: 'not tried' });
		expect(outcomeOf('testD', log).outcome).toBe('not tried');
	});

	it('names every UI test', () => {
		const swift = readFileSync(
			join(repoRoot, 'scripts/iphone/ui-tests/PhoneTests/PhoneTests.swift'),
			'utf8'
		);
		const tests = [...swift.matchAll(/func (test\w+)\(/g)].map((m) => m[1]);
		expect(Object.keys(UI_TESTS).sort()).toEqual(tests.sort());
	});

	it('writes failures first, each on one line', () => {
		const text = summary('Safari', [
			{ name: 'opens', outcome: 'passed' },
			{ name: 'sorts', outcome: 'failed', note: 'a | b\nc' }
		]);
		expect(text).toContain('1 failed, 0 not tried, 1 passed');
		expect(text).toMatch(/\| failed \| sorts \| a \\\| b c \|\n\| passed/);
	});
});
