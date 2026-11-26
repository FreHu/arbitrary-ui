import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { install } from '@arbitrary-ui/viewer/plugins';
import { music } from '../viewer';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { wavUri } from './wav-for-specs';
import { QualityCheck } from './quality-check.svelte';
import { notCheckedText } from './quality-words';
import { t } from '../i18n/index';

install(music);

/**
 * Builds a second of 16-bit 44.1 kHz WAV whose content stops at `top`, as random-phase sines 25 Hz
 * apart: a lossless file made from a lossy one, when `top` is an encoder's cutoff.
 */
function wav(top: number): string {
	const rate = 44100;
	const n = rate;
	const s = new Float32Array(n);
	let seed = 3;
	for (let f = 50; f < top; f += 25) {
		seed = (seed * 1664525 + 1013904223) >>> 0;
		const phase = (seed / 2 ** 32) * 2 * Math.PI;
		const w = (2 * Math.PI * f) / rate;
		for (let i = 0; i < n; i++) s[i] += Math.sin(w * i + phase);
	}
	const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
	return wavUri(
		s.map((v) => (v / peak) * 0.5),
		rate,
		16
	);
}

describe('the quality check', () => {
	it("tells a lossless file made from a lossy one, and draws the whole track up to the file's top", async () => {
		await page.viewport(1200, 1000);
		await render(Preview, { value: wav(16000) });
		const button = page.getByRole('button', { name: t('music.quality.check') });
		await expect.element(button).toBeVisible();
		await button.click();
		await expect.element(page.getByText(t('music.quality.bad'))).toBeVisible();
		await expect
			.element(
				page.getByText(
					/^Not lossless: made from a lossy file, nothing above 1[56]\.\d kHz$/
				)
			)
			.toBeVisible();
		await expect
			.element(
				page.getByText(`WAV · 44.1 kHz · ${t('music.quality.bits', { n: 16 })}`)
			)
			.toBeVisible();
		await expect
			.element(
				page.getByRole('img', {
					name: t('music.quality.picture', { top: '22.1 kHz' })
				})
			)
			.toBeVisible();
		// The picture is drawn: content below the wall is bright, above it dark.
		const canvas = document.querySelector<HTMLCanvasElement>(
			'.au-quality-picture canvas'
		)!;
		const g = canvas.getContext('2d')!;
		const brightness = (hz: number) => {
			const row = Math.round(canvas.height * (1 - hz / 22050));
			const d = g.getImageData(0, row, canvas.width, 1).data;
			let sum = 0;
			for (let i = 0; i < d.length; i += 4) sum += d[i];
			return sum / (d.length / 4);
		};
		expect(brightness(8000)).toBeGreaterThan(brightness(19000) + 50);
	});

	it('takes a file whose content runs to the top as lossless', async () => {
		await render(Preview, { value: wav(21900) });
		await page.getByRole('button', { name: t('music.quality.check') }).click();
		await expect.element(page.getByText(t('music.quality.good'))).toBeVisible();
		await expect
			.element(page.getByText(/^Lossless, sound up to 2[12]\.\d kHz$/))
			.toBeVisible();
	});

	it('says why it failed: a read that failed is not a decode that failed', async () => {
		const check = new QualityCheck();
		await check.run(() => Promise.reject(new Error('NotFoundError')), 320);
		expect(check.phase).toBe('failed');
		expect(check.failure).toEqual({ why: 'read', reason: 'NotFoundError' });
		expect(
			notCheckedText({ phase: 'failed', failure: check.failure }, 'en')
		).toBe(t('music.quality.readFailed', { reason: 'NotFoundError' }));
		await check.run(
			() => Promise.resolve(new Uint8Array([1, 2, 3]).buffer),
			320
		);
		expect(check.failure?.why).toBe('decode');
		check.destroy();
	});
});
