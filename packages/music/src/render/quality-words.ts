// A quality check's findings and format in the reader's words and number format.
import { t } from '../i18n/index';
import type { Finding } from '../infer/quality';
import type { SoundFormat } from '../infer/sound-format';

export function kHz(hz: number, locale: string | undefined): string {
	return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(hz / 1000)} kHz`;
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
