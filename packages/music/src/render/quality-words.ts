// A quality check's findings and format in the reader's words and number format.
import { t } from '../i18n/index';
import type { Finding } from '../infer/quality';
import type { SoundFormat } from '../infer/sound-format';
import type { NotChecked } from './quality-album.svelte';

export function kHz(hz: number, locale: string | undefined): string {
	return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(hz / 1000)} kHz`;
}

/** Why a song has no verdict, in the reader's words. */
export function notCheckedText(
	q: NotChecked,
	locale: string | undefined
): string {
	if (q.phase === 'link') return t('music.quality.link');
	if (q.phase === 'tooLong')
		return t('music.quality.tooLong', {
			size: `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(q.needed / 2 ** 30)} GB`
		});
	if (q.failure?.why === 'read')
		return t('music.quality.readFailed', { reason: q.failure.reason ?? '' });
	if (q.failure?.why === 'stopped') return t('music.quality.stopped');
	return t('music.quality.failed');
}

export function findingText(f: Finding, locale: string | undefined): string {
	switch (f.kind) {
		case 'upsampled':
			return t('music.quality.upsampled', {
				from: kHz(f.from, locale),
				hz: kHz(f.hz, locale)
			});
		case 'padded':
			return t('music.quality.padded');
		case 'clipped':
			return t('music.quality.clipped', {
				count: f.places,
				n: new Intl.NumberFormat(locale).format(f.places)
			});
		default:
			return t(`music.quality.${f.kind}`, { hz: kHz(f.hz, locale) });
	}
}

/** `FLAC · 44.1 kHz · 24-bit`, `MP3 · 44.1 kHz · 320 kbps · LAME3.100`. */
export function formatLine(f: SoundFormat, locale: string | undefined): string {
	const nf = new Intl.NumberFormat(locale);
	return [
		f.codec === 'unknown' ? undefined : f.codec,
		f.sampleRate && kHz(f.sampleRate, locale),
		f.bitDepth && t('music.quality.bits', { n: f.bitDepth }),
		!f.lossless && f.kbps ? `${nf.format(f.kbps)} kbps` : undefined,
		f.encoder
	]
		.filter(Boolean)
		.join(' · ');
}
