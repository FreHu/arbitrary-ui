// The site's prerendered pages hydrate CodeText: the server must write what the browser's first
// render makes, whether or not the highlighter is loaded on the server already.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { loadSyntax } from '@arbitrary-ui/core/infer/values/syntax-loader.svelte';
import CodeText from './CodeText.svelte';

describe('CodeText on the server', () => {
	it('writes the text plain, even once the highlighter has loaded', async () => {
		await loadSyntax();
		const { body } = render(CodeText, {
			props: { text: '{ "a": 1 }', lang: 'json' }
		});
		expect(body).not.toContain('<span');
		expect(body).toContain('{ "a": 1 }');
	});
});
