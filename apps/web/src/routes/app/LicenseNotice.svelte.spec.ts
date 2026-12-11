import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import {
	ACME,
	signedKey,
	testSigner,
	type TestSigner
} from '@arbitrary-ui/core/license/key-testing';
import { License } from '#web/license.svelte.ts';
import LicenseNotice from './LicenseNotice.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

let signer: TestSigner;
beforeAll(async () => {
	signer = await testSigner();
});
beforeEach(() => localStorage.clear());

const noFile: typeof fetch = () =>
	Promise.resolve(new Response('', { status: 404 }));

async function shown(key = '') {
	const license = new License(signer.publicKey);
	if (key) await license.setTyped(key);
	await license.start(noFile);
	await render(LicenseNotice, { license });
	return license;
}
const notice = () => page.getByText(/hosting its own copy needs a license/);

// Specs run off the public site, so the notice sees a self-hosted copy; license.spec.ts holds that
// the public site counts as none.
describe('the license notice on a self-hosted copy', () => {
	it('says a company hosting its own copy needs a license, links the terms, and stays away once dismissed', async () => {
		await shown();
		await expect.element(notice()).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'Licenses' }))
			.toHaveAttribute('href', expect.stringMatching(/\/business$/));
		await page.getByRole('button', { name: 'Dismiss' }).click();
		await expect.element(notice()).not.toBeInTheDocument();

		document.body.replaceChildren();
		await shown();
		await expect
			.element(page.getByRole('button', { name: 'Dismiss' }))
			.not.toBeInTheDocument();
	});

	it('stays away under a valid key', async () => {
		await shown(
			await signedKey(
				{ ...ACME, expires: '2999-12-31' },
				signer.pair.privateKey
			)
		);
		await expect.element(notice()).not.toBeInTheDocument();
	});

	it('comes back once a key has expired, even after it was dismissed before', async () => {
		localStorage.setItem('arbitrary-ui:license-notice', 'no-key');
		await shown(
			await signedKey(
				{ ...ACME, expires: '2020-01-31' },
				signer.pair.privateKey
			)
		);
		await expect.element(notice()).toBeVisible();
	});
});
