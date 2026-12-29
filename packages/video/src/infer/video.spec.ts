import { describe, expect, it } from 'vitest';
import { videoPath } from './video';

describe('videoPath', () => {
	it('is all of a text that is one path, not a sentence or an extension', () => {
		expect(videoPath('clips/a.mp4', ['note'])).toBe('clips/a.mp4');
		expect(videoPath('My trip.mp4', ['file'])).toBe('My trip.mp4');
		expect(videoPath('cut it from trip.mp4', ['note'])).toBeUndefined();
		expect(videoPath('.mp4', ['extensions'])).toBeUndefined();
	});
	it("reads an opened video's own name, spaces and all", () => {
		expect(videoPath('My trip.mp4')).toBe('My trip.mp4');
	});
});
