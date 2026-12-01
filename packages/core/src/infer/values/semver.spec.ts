import { describe, expect, it } from 'vitest';
import { isVersionSpec, parseSemver } from './semver';
import { compareValues } from '../table';

describe('semantic versions', () => {
	it('sort by semver precedence', () => {
		// The order semver.org gives, shuffled.
		const ordered = [
			'1.0.0-alpha',
			'1.0.0-alpha.1',
			'1.0.0-alpha.beta',
			'1.0.0-beta',
			'1.0.0-beta.2',
			'1.0.0-beta.11',
			'1.0.0-rc.1',
			'1.0.0',
			'v1.2.0',
			'1.9.0',
			'1.10.0',
			'2.0.0'
		];
		const shuffled = [...ordered].reverse();
		[shuffled[0], shuffled[5]] = [shuffled[5], shuffled[0]];
		expect(shuffled.sort(compareValues)).toEqual(ordered);
	});
	it('build data does not change the order', () => {
		expect(compareValues('1.0.0+build.5', '1.0.0')).toBe(0);
	});
	it('only full x.y.z versions', () => {
		for (const s of ['1.2', '01.2.3', '1.2.3.4', 'version 1.2.3'])
			expect(parseSemver(s)).toBeUndefined();
	});
});

describe('version specifiers', () => {
	it('versions and ranges as package managers write them', () => {
		for (const s of [
			'5.3.0',
			'^5.0.0',
			'~1.2',
			'>=18',
			'>=1.2.0 <2',
			'1.x || 2.x',
			'1.0 - 2.0',
			'*',
			'latest',
			'workspace:^',
			'v2.0.0-rc.1'
		])
			expect(isVersionSpec(s), s).toBe(true);
	});
	it('not words, commands or paths', () => {
		for (const s of [
			'vite dev',
			'Brno',
			'node scripts/x.ts',
			'./src/lib/*',
			'',
			'v'
		])
			expect(isVersionSpec(s), s).toBe(false);
	});
});
