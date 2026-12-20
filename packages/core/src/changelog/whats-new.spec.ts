import { describe, expect, it } from 'vitest';
import { parseChangelog } from './changelog';
import {
	checkWhatsNew,
	takeWhatsNew,
	whatsNewAfter,
	whatsNewEntries,
	type WhatsNewAfter
} from './whats-new';

/** Stands in for VS Code's global state or `chrome.storage.local`: one stored version. */
function memory(stored?: string) {
	const store = {
		version: stored as string | undefined,
		get: () => store.version,
		set: (v: string) => void (store.version = v)
	};
	return store;
}

const take = (
	store: ReturnType<typeof memory>,
	running: string,
	after: WhatsNewAfter = 'minor'
) => takeWhatsNew(store, running, after);

describe('whether What’s new shows as an extension starts', () => {
	it('stays silent on a fresh install, and keeps the version as seen', async () => {
		const store = memory();
		expect(await take(store, '0.13.0')).toBeUndefined();
		expect(store.version).toBe('0.13.0');
	});

	it('stays silent on a reload of the same version', async () => {
		const store = memory('0.13.0');
		expect(await take(store, '0.13.0')).toBeUndefined();
		expect(store.version).toBe('0.13.0');
	});

	it('shows after an update over the threshold, storing the new version first', async () => {
		const store = memory('0.12.0');
		expect(await take(store, '0.13.0')).toBe('0.12.0');
		expect(store.version).toBe('0.13.0');
	});

	it('shows only once: a reload while it shows finds the version already seen', async () => {
		const store = memory('0.12.0');
		expect(await take(store, '0.13.0')).toBe('0.12.0');
		expect(await take(store, '0.13.0')).toBeUndefined();
	});

	it('stays silent on a patch under the default threshold, and keeps the version last shown', async () => {
		const store = memory('0.12.0');
		expect(await take(store, '0.12.1')).toBeUndefined();
		expect(store.version).toBe('0.12.0');
		// A reload of the patch stays silent too.
		expect(await take(store, '0.12.1')).toBeUndefined();
	});

	it('turned off, counts each version as seen: turned on again, news start from there', async () => {
		const store = memory('0.12.0');
		expect(await take(store, '0.13.0', 'never')).toBeUndefined();
		expect(await take(store, '0.14.0', 'never')).toBeUndefined();
		expect(store.version).toBe('0.14.0');
		expect(await take(store, '0.15.0', 'minor')).toBe('0.14.0');
	});

	it('lists a silent patch’s fixes with the next update over the threshold', async () => {
		const entries = parseChangelog(`
## [0.14.0] - 2026-12-30
- Features.

## [0.13.1] - 2026-12-20
- Fixes.

## [0.13.0] - 2026-12-10
- Shown before.
`);
		const store = memory('0.13.0');
		expect(await take(store, '0.13.1')).toBeUndefined();
		const since = await take(store, '0.14.0');
		expect(since).toBe('0.13.0');
		expect(store.version).toBe('0.14.0');
		expect(
			whatsNewEntries(entries, since!, '0.14.0').map((e) => e.version)
		).toEqual(['0.14.0', '0.13.1']);
	});

	it('stays silent on a downgrade, and stores the older version', async () => {
		const store = memory('0.13.0');
		expect(await take(store, '0.12.0')).toBeUndefined();
		expect(store.version).toBe('0.12.0');
	});

	it('treats a stored value that is not a version as a fresh install', async () => {
		const store = memory('yesterday');
		expect(await take(store, '0.13.0')).toBeUndefined();
		expect(store.version).toBe('0.13.0');
	});

	it.each([
		['0.12.0', '0.12.1', 'patch', true],
		['0.12.0', '0.12.1', 'minor', false],
		['0.12.3', '0.13.0', 'minor', true],
		['0.12.0', '0.13.0', 'major', false],
		['0.12.0', '1.0.0', 'major', true],
		['0.12.0', '1.0.0', 'never', false]
	] as const)(
		'from %s to %s with the threshold %s shows: %s',
		(from, to, after, shows) => {
			const check = checkWhatsNew(from, to, after);
			expect(check.store).toBe(shows || after === 'never' ? to : undefined);
			expect(check.since !== undefined).toBe(shows);
		}
	);

	it('reads an unknown threshold as the default', () => {
		expect(whatsNewAfter('patch')).toBe('patch');
		expect(whatsNewAfter('sometimes')).toBe('minor');
		expect(whatsNewAfter(undefined)).toBe('minor');
	});

	it('lists the versions since the one seen, up to the running one, never Unreleased', () => {
		const entries = parseChangelog(`
## [Unreleased]
- Not out yet.

## [0.14.0] - 2026-12-30
- Later.

## [0.13.0] - 2026-12-20
- Now.

## [0.12.1] - 2026-12-10
- Patch.

## [0.12.0] - 2026-12-01
- Seen.
`);
		expect(
			whatsNewEntries(entries, '0.12.0', '0.13.0').map((e) => e.version)
		).toEqual(['0.13.0', '0.12.1']);
	});
});
