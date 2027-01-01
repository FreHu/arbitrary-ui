import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { imagesCore } from '../core';
import { whyNotShown } from './thumbnail-why';

install(imagesCore);
afterAll(() => uninstall('images'));

const ok = { missing: false };

describe('whyNotShown', () => {
	it('says nothing while the image is fine', () => {
		expect(whyNotShown({}, 'a.png', ok, undefined)).toBeUndefined();
	});

	it('says a file is missing before anything else', () => {
		expect(
			whyNotShown(
				{},
				'a.png',
				{ missing: true, failed: 'x' },
				{ damaged: true }
			)
		).toBe(whyNotShown({}, 'a.png', { missing: true }, undefined));
		expect(whyNotShown({}, 'a.png', { missing: true }, undefined)).toBeTruthy();
	});

	it('gives the reason a read failed', () => {
		expect(
			whyNotShown(
				{},
				'a.png',
				{ missing: false, failed: 'Folder closed' },
				undefined
			)
		).toContain('Folder closed');
	});

	it('tells a damaged file from a format the browser cannot draw', () => {
		const damaged = whyNotShown({}, 'a.png', ok, { damaged: true });
		const preview = whyNotShown({}, 'a.png', ok, {
			format: 'TIFF',
			preview: 'blob:x'
		});
		const cant = whyNotShown({}, 'a.png', ok, { format: 'TIFF' });
		expect(new Set([damaged, preview, cant]).size).toBe(3);
		expect(preview).toContain('TIFF');
		expect(cant).toContain('TIFF');
	});
});
