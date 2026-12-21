import { expect, it } from 'vitest';
import { install } from '@arbitrary-ui/viewer/plugins';
import Preview from '@arbitrary-ui/viewer/render/Preview.svelte';
import '@arbitrary-ui/viewer/render/layout.css';
import { render } from 'vitest-browser-svelte';
import { music } from '../viewer';
import { t } from '../i18n/index';

install(music);

it('BBC audiowaveform JSON is drawn as its waveform, with how many levels it holds and how long it lasts', async () => {
	const levels = Array.from({ length: 200 }, (_, i) => {
		const high = Math.round(100 * Math.abs(Math.sin(i / 9)));
		return i % 2 ? high : -high;
	});
	await render(Preview, {
		value: {
			version: 2,
			channels: 1,
			sample_rate: 8000,
			samples_per_pixel: 160,
			bits: 8,
			length: 100,
			data: levels
		}
	});
	await expect
		.poll(() => document.querySelector('.au-peaks .au-waveform'))
		.toBeTruthy();
	expect(document.querySelector('.au-peaks .readout')?.textContent).toContain(
		t('music.value.waveformTimed', { count: 100, n: '100', duration: '2.0 s' })
	);
});
