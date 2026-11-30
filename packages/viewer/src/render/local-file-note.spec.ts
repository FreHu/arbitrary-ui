import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	localFileProblem,
	localFileTitle,
	localImageCaption
} from './local-file-note';

describe('localFileTitle', () => {
	it('says nothing for a file that is fine', () => {
		expect(localFileTitle('a.png', {})).toBeUndefined();
	});
	it('names the path of a missing file', () => {
		expect(localFileTitle('a.png', { missing: true })).toBe(
			t('value.localMissing', { path: 'a.png' })
		);
	});
	it('gives the reason for an unreadable one, over missing', () => {
		expect(localFileTitle('a.png', { missing: true, failed: 'denied' })).toBe(
			t('value.localUnreadable', { path: 'a.png', reason: 'denied' })
		);
	});
});

describe('localFileProblem', () => {
	it('is missing without a reason, unreadable with one', () => {
		expect(localFileProblem('a.png')).toBe(
			t('value.localMissing', { path: 'a.png' })
		);
		expect(localFileProblem('a.png', 'denied')).toBe(
			t('value.localUnreadable', { path: 'a.png', reason: 'denied' })
		);
	});
});

describe('localImageCaption', () => {
	it('tells missing from unreadable', () => {
		expect(localImageCaption('dot', false)).toBe(
			t('value.markdownImageMissing', { name: 'dot' })
		);
		expect(localImageCaption('dot', true)).toBe(
			t('value.markdownImageUnreadable', { name: 'dot' })
		);
	});
});
