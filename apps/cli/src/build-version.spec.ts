import { describe, expect, it } from 'vitest';
import { buildVersion } from './build-version';

describe('buildVersion', () => {
	it('prints a release built at its clean tag as the version alone', () => {
		expect(
			buildVersion('0.5.0', { tag: 'v0.5.0', commit: '07be39d', dirty: false })
		).toBe('0.5.0');
	});

	it('stamps any other build with its commit, and with -dirty when files changed', () => {
		const at = { tag: null, commit: '07be39d', dirty: false };
		expect(buildVersion('0.5.0', at)).toBe('0.5.0+07be39d');
		expect(buildVersion('0.5.0', { ...at, dirty: true })).toBe(
			'0.5.0+07be39d-dirty'
		);
		expect(
			buildVersion('0.5.0', { tag: 'v0.5.0', commit: '07be39d', dirty: true })
		).toBe('0.5.0+07be39d-dirty');
		expect(
			buildVersion('0.6.0', { tag: 'v0.5.0', commit: '07be39d', dirty: false })
		).toBe('0.6.0+07be39d');
	});

	it('keeps the version where git could not say what was built', () => {
		expect(
			buildVersion('0.5.0', { tag: null, commit: null, dirty: false })
		).toBe('0.5.0');
	});
});
