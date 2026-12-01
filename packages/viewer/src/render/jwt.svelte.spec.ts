import { expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import Preview from './Preview.svelte';
import { renderView } from './table-testing';
import './layout.css';

/** Writes a token's part as JWT does: base64url, no padding. */
const part = (json: string) =>
	btoa(json).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

it('shows a token whose header holds a whole number past 2^53', async () => {
	const token = [
		part('{"alg":"HS256","typ":"JWT","kid":9007199254740993}'),
		part('{"sub":"ann"}'),
		'c2lnbmF0dXJl'
	].join('.');
	await renderView(Preview, { value: { token } });
	await expect
		.element(page.getByText(t('value.jwtBadge', { alg: 'HS256' })))
		.toBeVisible();
});
