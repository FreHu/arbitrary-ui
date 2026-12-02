import { describe, expect, it } from 'vitest';
import { parseMarkdown } from './markdown';
import { syntaxRequested } from './values/syntax-loader.svelte';

// Its own file: twinkleplop loads once per module, and this checks what starts it.
describe('a markdown document read', () => {
	it('starts loading what colors its code blocks, but not for blocks of data or prose alone', () => {
		parseMarkdown('# Notes\n\nNo code here.\n\n```csv\na,b\n1,2\n```\n');
		expect(syntaxRequested()).toBe(false);
		parseMarkdown('# Query\n\n```graphql\nquery Q { a }\n```\n');
		expect(syntaxRequested()).toBe(true);
	});
});
