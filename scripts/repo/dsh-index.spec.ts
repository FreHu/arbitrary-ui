// The plugin index the site serves to DeepSeek Harness, which rejects the whole file when one rule of
// its format is broken: the reader then finds nothing under Discover.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dshIndex, dshVersions, readDshIndex } from '../lib/dsh-index.ts';

const root = join(import.meta.dirname, '..', '..');
const index = readDshIndex(root);
const [plugin] = index.plugins;
const NOW = new Date('2027-01-02T03:04:05.678Z');

describe('the DeepSeek Harness plugin index', () => {
	it("is what the plugin's manifest and icon give, this version listed", () => {
		expect(dshIndex(root, dshVersions(index), NOW)).toEqual(index);
	});

	it("keeps to the format's rules", () => {
		expect(index.format).toBe(1);
		expect(index.plugins).toHaveLength(1);
		for (const text of [
			index.title,
			plugin.title,
			plugin.description,
			plugin.author
		])
			expect(text.trim()).not.toBe('');
		expect(plugin.homepage).toMatch(/^https:\/\//);
		expect(plugin.repository.url).toMatch(/^https:\/\/[^?#@]+$/);
		expect(plugin.repository.directory).toMatch(/^[\w@+-]+(\/[\w@+-]+)*$/);
		const icon = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/]+={0,2})$/.exec(
			plugin.icon
		)?.[1];
		expect(Buffer.from(icon ?? '', 'base64').toString()).toContain('</svg>');
		expect(Buffer.from(icon ?? '', 'base64').length).toBeLessThan(32 * 1024);
	});

	it('lists each version once, at a time in seconds', () => {
		const versions = dshVersions(index);
		expect(new Set(versions.map((v) => v.version)).size).toBe(versions.length);
		for (const v of versions) {
			expect(v.version).toMatch(/^\d+\.\d+\.\d+$/);
			expect(Number.isInteger(v.publishTimestamp)).toBe(true);
			// Milliseconds would be a thousand times as many, which the format refuses.
			expect(v.publishTimestamp).toBeGreaterThan(1.7e9);
			expect(v.publishTimestamp).toBeLessThan(1e11);
			expect(v.source).toEqual({ type: 'npm' });
			expect(v.engines.dsh).toMatch(/^[\^~]?\d+\.\d+\.\d+/);
		}
	});

	it('gains a new version first, and the earlier ones stay as they were', () => {
		const [current, ...earlier] = dshVersions(index);
		expect(dshVersions(dshIndex(root, earlier, NOW))).toEqual([
			{ ...current, publishTimestamp: 1798859045 },
			...earlier
		]);
	});
});
