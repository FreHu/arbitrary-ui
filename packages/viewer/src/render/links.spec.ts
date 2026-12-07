import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { shutBecause } from './links';

describe('shutBecause', () => {
	it('says why a link that failed didn’t open, where the host knows', () => {
		expect(
			shutBecause({ failed: true, reason: 'the file is locked' }, 'notes.md')
		).toBe(
			t('link.failedBecause', {
				file: 'notes.md',
				reason: 'the file is locked'
			})
		);
		expect(shutBecause({ failed: true }, 'notes.md')).toBe(
			t('link.failed', { file: 'notes.md' })
		);
	});

	it('says nothing for a link that opened', () => {
		expect(shutBecause({ opened: true }, 'notes.md')).toBeUndefined();
	});
});
