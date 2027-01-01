import { describe, expect, it } from 'vitest';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	localFileProblem,
	localFileTitle,
	localImageCaption
} from './local-file-note';

const inFolder = {};
const alone = { openedAlone: true };
const unnamed = { named: false };

describe('localFileTitle', () => {
	it('says nothing for a file that is fine', () => {
		expect(localFileTitle(inFolder, 'a.png', {})).toBeUndefined();
	});
	it('names the path of a missing file', () => {
		expect(localFileTitle(inFolder, 'a.png', { missing: true })).toBe(
			"a.png isn't there."
		);
	});
	it('gives the reason for an unreadable one, over missing', () => {
		expect(
			localFileTitle(inFolder, 'a.png', { missing: true, failed: 'denied' })
		).toBe("Couldn't read a.png: denied.");
	});
});

describe('localFileProblem', () => {
	it('sends to the folder only where the data was opened without one, as a link does', () => {
		expect(localFileProblem(alone, 'a.png')).toBe(
			t('link.noFolder', { file: 'a.png' })
		);
		expect(localFileProblem(alone, 'a.png', 'denied')).toBe(
			"Couldn't read a.png: denied."
		);
	});

	it('names no path in a gallery, but where its folder was never opened', () => {
		expect(localFileProblem(inFolder, 'a.png', undefined, unnamed)).toBe(
			"This image isn't there."
		);
		expect(localFileProblem(inFolder, 'a.png', 'denied', unnamed)).toBe(
			"Couldn't read this image: denied."
		);
		expect(localFileProblem(alone, 'a.png', undefined, unnamed)).toBe(
			t('link.noFolder', { file: 'a.png' })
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
