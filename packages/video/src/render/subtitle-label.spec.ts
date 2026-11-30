import { describe, expect, it } from 'vitest';
import { install } from '@arbitrary-ui/core/plugins';
import { videoCore } from '../core';
import type { SubtitleTrack } from '../infer/subtitles';
import { subtitleLabel } from './subtitle-label';

install(videoCore);

const track = (name?: string, language?: string): SubtitleTrack => ({
	name,
	language,
	forced: false,
	cues: () => Promise.resolve([])
});
const labels = (all: SubtitleTrack[], locale = 'en') =>
	all.map((x, i) => subtitleLabel(locale, x, i, all));

describe('subtitleLabel', () => {
	it("names a track by its own name, else its language's name, else its language code", () => {
		expect(labels([track('Signs', 'en')])).toEqual(['Signs']);
		expect(labels([track(undefined, 'cs')])).toEqual(['Czech']);
		expect(labels([track(undefined, 'cs')], 'cs')).toEqual(['čeština']);
		expect(labels([track(undefined, 'zz-not-a-language')])).toHaveLength(1);
	});

	it('numbers a track that has neither, by its place', () => {
		expect(labels([track('Signs'), track(), track()])).toEqual([
			'Signs',
			'Subtitles 2',
			'Subtitles 3'
		]);
	});

	it('numbers tracks that share a name, counting only those', () => {
		expect(
			labels([
				track(undefined, 'cs'),
				track('Signs'),
				track(undefined, 'cze'),
				track('Czech')
			])
		).toEqual(['Czech (1)', 'Signs', 'Czech (2)', 'Czech (3)']);
	});
});
