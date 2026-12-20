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
		stored.set(SEEN, '0.9.0');
		const seen = new ChangelogSeen(entries);
		expect(seen.unseen).toBe(true);
		expect(seen.open()).toBe('0.9.0');
		expect(seen.unseen).toBe(false);
		expect(stored.get(SEEN)).toBe('0.10.0');
	});

	it('starts over when what was kept is not a version', () => {
		stored.set(SEEN, 'yesterday');
		expect(new ChangelogSeen(entries).unseen).toBe(false);
		expect(stored.get(SEEN)).toBe('0.10.0');
	});
});
