import { describe, expect, it } from 'vitest';
import { install } from '@arbitrary-ui/core/plugins';
import { musicCore } from '../core';
import { playlistCaption } from './playlist-caption';

install(musicCore);

describe('playlistCaption', () => {
	it('counts the songs and adds their total length once every song has one', () => {
		const tracks = [{ duration: 60 }, { duration: 125 }, { duration: 5 }];
		expect(playlistCaption(tracks, 'en').shown).toBe('3 songs · 3:10');
	});

	it('reads the length out for a screen reader', () => {
		const said = playlistCaption(
			[{ duration: 60 }, { duration: 125 }],
			'en'
		).said;
		expect(said).toContain('2 songs');
		expect(said).not.toBe('2 songs · 3:05');
	});

	it('says only the count while a song has no length yet', () => {
		expect(playlistCaption([{ duration: 60 }, {}], 'en')).toEqual({
			shown: '2 songs',
			said: '2 songs'
		});
		expect(playlistCaption([{ title: 'a' }], 'en').shown).toBe('1 song');
	});
});
