import { describe, expect, it, onTestFinished, vi } from 'vitest';

describe('a markdown document read', () => {
	it('starts loading what colors its code blocks, but not for blocks of data, drawings or prose alone', async () => {
		// Modules of its own: twinkleplop loads once per module, and this checks what starts it.
		vi.resetModules();
		onTestFinished(() => void vi.resetModules());
		const { install } = await import('../plugins');
		const { parseMarkdown } = await import('./markdown');
		const { syntaxRequested } = await import('./values/syntax-loader.svelte');
		// A plugin that draws ```mermaid blocks, as the diagrams plugin does: their code isn't shown.
		install({ name: 'draws-mermaid', fences: { mermaid: {} } } as never);

		parseMarkdown('# Notes\n\nNo code here.\n\n```csv\na,b\n1,2\n```\n');
		expect(syntaxRequested()).toBe(false);
		parseMarkdown('# Flow\n\n```mermaid\nflowchart LR\nA --> B\n```\n');
		expect(syntaxRequested()).toBe(false);
		parseMarkdown('# Query\n\n```graphql\nquery Q { a }\n```\n');
		expect(syntaxRequested()).toBe(true);
	});
});
