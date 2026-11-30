import { afterAll, describe, expect, it } from 'vitest';
import { install, uninstall } from '@arbitrary-ui/core/plugins';
import { picturesCore } from '../core';
import { whyNotShown } from './thumbnail-why';

install(picturesCore);
afterAll(() => uninstall('pictures'));

const ok = { missing: false };

describe('whyNotShown', () => {
	it('says nothing while the picture is fine', () => {
		expect(whyNotShown(ok, undefined)).toBeUndefined();
	});

	it('says a file is missing before anything else', () => {
		expect(whyNotShown({ missing: true, failed: 'x' }, { damaged: true })).toBe(
			whyNotShown({ missing: true }, undefined)
		);
		expect(whyNotShown({ missing: true }, undefined)).toBeTruthy();
	});

	it('gives the reason a read failed', () => {
		expect(
			whyNotShown({ missing: false, failed: 'Folder closed' }, undefined)
		).toContain('Folder closed');
	});

	it('tells a damaged file from a format the browser cannot draw', () => {
		const damaged = whyNotShown(ok, { damaged: true });
		const preview = whyNotShown(ok, { format: 'TIFF', preview: 'blob:x' });
		const cant = whyNotShown(ok, { format: 'TIFF' });
		expect(new Set([damaged, preview, cant]).size).toBe(3);
		expect(preview).toContain('TIFF');
		expect(cant).toContain('TIFF');
	});
});
