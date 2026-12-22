import { describe, expect, it } from 'vitest';
import { acceptLoaded } from './load-state';

describe('accepting a document read result', () => {
	it('takes a retry that returns the version that was already known, after a failed read', () => {
		expect(
			acceptLoaded({
				state: 'error',
				startKnown: 'v1',
				nowKnown: 'v1',
				loadedVersion: 'v1'
			})
		).toBe(true);
	});

	it('takes a same-version read again when the file is shown, so a changed aui file arrives', () => {
		expect(
			acceptLoaded({
				state: 'ready',
				startKnown: 'v1',
				nowKnown: 'v1',
				loadedVersion: 'v1'
			})
		).toBe(true);
	});

	it('drops an answer from before a newer write started while it read', () => {
		expect(
			acceptLoaded({
				state: 'ready',
				startKnown: 'v1',
				nowKnown: 'v2',
				loadedVersion: 'v1'
			})
		).toBe(false);
	});
});
