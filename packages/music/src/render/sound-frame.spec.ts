import { describe, expect, it } from 'vitest';
import { FrameClock, MAX_FRAME_SECONDS } from './sound-frame';

describe('the frame clock', () => {
	it('counts the first frame as one 60 Hz frame', () => {
		expect(new FrameClock().seconds(5000)).toBeCloseTo(1 / 60);
	});

	it('reports the time between frames in seconds', () => {
		const clock = new FrameClock();
		clock.seconds(1000);
		expect(clock.seconds(1016)).toBeCloseTo(0.016);
	});

	it('takes a long gap (a hidden tab) as a pause, not time to catch up', () => {
		const clock = new FrameClock();
		clock.seconds(1000);
		expect(clock.seconds(31000)).toBe(MAX_FRAME_SECONDS);
		expect(clock.seconds(31016)).toBeCloseTo(0.016);
	});
});
