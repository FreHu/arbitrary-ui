import { describe, expect, it } from 'vitest';
import { isLrc, parseLrc } from './lrc';

describe('parseLrc', () => {
	it('reads header tags, lines in time order, a chorus at several times, and gaps', () => {
		const lyrics = parseLrc(
			[
				'[ti:Dance of Death]',
				'[ar:Iron Maiden]',
				'[length: 08:36]',
				'[00:30.69]Let me tell you a story',
				'[01:12.10][00:45.30]A chorus, twice',
				'[00:50.00]',
				'[00:52]Whole seconds, no fraction',
				'[00:55:20]A colon before the hundredths'
			].join('\n')
		)!;
		expect(lyrics.tags).toEqual({
			ti: 'Dance of Death',
			ar: 'Iron Maiden',
			length: '08:36'
		});
		expect(lyrics.lines.map((l) => [l.time, l.text])).toEqual([
			[30.69, 'Let me tell you a story'],
			[45.3, 'A chorus, twice'],
			[50, ''],
			[52, 'Whole seconds, no fraction'],
			[55.2, 'A colon before the hundredths'],
			[72.1, 'A chorus, twice']
		]);
	});

	it('applies the offset: a positive one shows lyrics sooner', () => {
		const lyrics = parseLrc('[offset:+500]\n[00:10.00]one\n[00:20.00]two')!;
		expect(lyrics.lines.map((l) => l.time)).toEqual([9.5, 19.5]);
	});

	it("reads enhanced LRC's word timing", () => {
		const line = parseLrc(
			'[00:01.00]<00:01.00>Let <00:01.40>me <00:01.70>tell\n[00:03.00]plain'
		)!.lines[0];
		expect(line).toEqual({
			time: 1,
			text: 'Let me tell',
			words: [
				{ time: 1, text: 'Let' },
				{ time: 1.4, text: 'me' },
				{ time: 1.7, text: 'tell' }
			]
		});
	});

	it('is LRC only with two or more timed lines', () => {
		expect(isLrc('[00:01.00]just one')).toBe(false);
		expect(isLrc('Verse one\nVerse two')).toBe(false);
		expect(parseLrc('plain lyrics\nno times')).toBeUndefined();
		expect(isLrc('[ar:x]\n[00:01.00]a\n[00:02.00]b')).toBe(true);
	});
});
