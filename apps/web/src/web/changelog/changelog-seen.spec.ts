import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseChangelog } from '@arbitrary-ui/core/changelog/changelog';
import { ChangelogSeen } from './changelog-seen.svelte.ts';

const entries = parseChangelog(`
## [0.10.0] - 2026-11-17
- Pie charts sort their slices.

## [0.9.1] - 2026-11-16
- Markdown shows callouts.

## [0.9.0] - 2026-11-15
- Formulas draw.
`);

const SEEN = 'arbitrary-ui:changelog-seen';
const AFTER = 'arbitrary-ui:whats-new-after';
let stored: Map<string, string>;

beforeEach(() => {
	stored = new Map();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => void stored.set(key, value)
	});
});

describe('what this browser has seen of the changelog', () => {
	it('marks nothing new on a first visit, and keeps the newest version as seen', () => {
		expect(new ChangelogSeen(entries).unseen).toBe(false);
		expect(stored.get(SEEN)).toBe('0.10.0');
	});

	it('says changes came since the last look, and opening clears it', () => {
		// An update under the setting opens nothing by itself: the tile says it.
		stored.set(AFTER, 'major');
		stored.set(SEEN, '0.9.0');
		const seen = new ChangelogSeen(entries);
		expect(seen.unseen).toBe(true);
		expect(seen.open()).toBe('0.9.0');
		expect(seen.unseen).toBe(false);
		expect(stored.get(SEEN)).toBe('0.10.0');
	});

	it('opens by itself after an update over the setting, once', () => {
		stored.set(SEEN, '0.9.0');
		const seen = new ChangelogSeen(entries);
		expect(seen.updatedFrom).toBe('0.9.0');
		expect(stored.get(SEEN)).toBe('0.10.0');
		expect(seen.unseen).toBe(false);
		// A reload while it shows, or another tab.
		expect(new ChangelogSeen(entries).updatedFrom).toBeNull();
	});

	it('opens nothing on a first visit, a patch or a downgrade', () => {
		expect(new ChangelogSeen(entries).updatedFrom).toBeNull();
		stored.set(SEEN, '0.9.0');
		const patch = new ChangelogSeen(entries.slice(1));
		expect(patch.updatedFrom).toBeNull();
		expect(stored.get(SEEN)).toBe('0.9.0');
		stored.set(SEEN, '0.11.0');
		expect(new ChangelogSeen(entries).updatedFrom).toBeNull();
		expect(stored.get(SEEN)).toBe('0.10.0');
	});

	it('keeps the setting, and never counts each version as seen', () => {
		const seen = new ChangelogSeen(entries);
		seen.after = 'never';
		expect(stored.get(AFTER)).toBe('never');
		stored.set(SEEN, '0.9.0');
		const off = new ChangelogSeen(entries);
		expect(off.after).toBe('never');
		expect(off.updatedFrom).toBeNull();
		expect(stored.get(SEEN)).toBe('0.10.0');
	});

	it('starts over when what was kept is not a version', () => {
		stored.set(SEEN, 'yesterday');
		expect(new ChangelogSeen(entries).unseen).toBe(false);
		expect(stored.get(SEEN)).toBe('0.10.0');
	});
});
