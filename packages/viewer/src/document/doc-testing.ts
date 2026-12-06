import type { ViewerDoc } from '../types';

/** Builds a document for Viewer.svelte to show `text` with, in English and UTC, `more` over it. */
export const viewerDoc = (
	text: string,
	more: Partial<ViewerDoc> = {}
): ViewerDoc => ({
	text,
	auiOptions: {},
	format: { locale: 'en-US', timeZone: 'UTC' },
	theme: '',
	css: '',
	language: 'en',
	...more
});
