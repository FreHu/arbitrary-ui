import { describe, expect, it } from 'vitest';
import { install } from '@arbitrary-ui/core/plugins';
import { musicCore } from '../core';
import { findingText, formatLine } from './quality-words';

install(musicCore);

describe('findingText', () => {
	it('says a file whose content runs to the top is lossless, up to where it reaches', () => {
		expect(findingText({ kind: 'lossless', hz: 21900 }, 'en')).toBe(
			'Lossless, sound up to 21.9 kHz'
		);
	});

	it('says a lossless file made from a lossy one is not lossless, and where the copy cut', () => {
		expect(findingText({ kind: 'fromLossy', hz: 16000 }, 'en')).toBe(
			'Not lossless: made from a lossy file, nothing above 16.0 kHz'
		);
	});
});

describe('formatLine', () => {
	it('names a WAV by its rate and bits, no bitrate for a lossless file', () => {
		expect(
			formatLine(
				{
					codec: 'WAV',
					lossless: true,
					sampleRate: 44100,
					bitDepth: 16,
					kbps: 1411
				},
				'en'
			)
		).toBe('WAV · 44.1 kHz · 16-bit');
	});
});
