import {
	brandRule,
	checkLicenseKey,
	siteAllowed
} from '@arbitrary-ui/core/license/key';
import { SITE } from '@arbitrary-ui/core/site';
import { describe, expect, it } from 'vitest';
import { SITE_LICENSE_KEY } from './site-license';

describe('the site’s license key', () => {
	it('lets the site’s tags drop their brand line, on the site and its previews', async () => {
		const check = await checkLicenseKey(SITE_LICENSE_KEY);
		expect(brandRule(check)).toBe('own-or-none');
		if (!check.valid) return;
		for (const url of [SITE, 'https://main.arbitrary-ui.pages.dev/'])
			expect(siteAllowed(check.license, new URL(url))).toBe(true);
		expect(siteAllowed(check.license, new URL('https://acme.example/'))).toBe(
			false
		);
	});
});
