import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import * as source from '../source';
import type { ViewerDoc } from '../types';
import Viewer from '../Viewer.svelte';

// Counts the readings: a file of its own, since the module is stood in for whole.
vi.mock('../source', { spy: true });

const doc = (text: string, more: Partial<ViewerDoc> = {}): ViewerDoc => ({
	text,
	auiOptions: {},
	format: { locale: 'en-US', timeZone: 'UTC' },
	theme: '',
	css: '',
	language: 'en',
	...more
});

it('reads the text once when only a setting changes, so no view draws the same document again', async () => {
	const orders = '[{"id":1,"name":"a"},{"id":2,"name":"b"}]';
	const props = $state({ doc: doc(orders) });
	await render(Viewer, props);
	await expect
		.poll(() => document.querySelectorAll('.au-table tbody tr').length)
		.toBe(2);
	const readings = vi.mocked(source.readDocument).mock.calls.length;

	props.doc = doc(orders, { css: '.au-root { color: red; }' });
	props.doc = doc(orders, { theme: '.au-root { color: blue; }' });
	await new Promise((r) => setTimeout(r, 100));
	expect(vi.mocked(source.readDocument).mock.calls.length).toBe(readings);
});
