import { describe, expect, it } from 'vitest';
import { isOpenApi, openApiHint } from './openapi';
import { formatValue } from './values';

describe('markdown', () => {
	const md = 'Use **bold** and [a link](https://example.com).';

	it('is a field named so, or hinted; never guessed from the text', () => {
		expect(formatValue('markdown_description', md).kind).toBe('markdown');
		expect(formatValue('bodyMarkdown', md).kind).toBe('markdown');
		expect(formatValue('description', md).kind).not.toBe('markdown');
		expect(
			formatValue('notes', md, undefined, {}, { format: 'markdown' }).kind
		).toBe('markdown');
	});

	it('an empty string reads "" whatever its hint', () => {
		for (const format of ['markdown', 'text', 'chip'] as const)
			expect(
				formatValue('description', '', undefined, {}, { format })
			).toMatchObject({
				kind: 'null',
				text: '""'
			});
	});

	it('is an OpenAPI document’s descriptions, by its version field', () => {
		expect(isOpenApi({ openapi: '3.1.0', info: {} })).toBe(true);
		expect(isOpenApi({ swagger: '2.0', info: {} })).toBe(true);
		expect(isOpenApi({ openapi: 3 })).toBe(false);
		expect(isOpenApi({ info: { description: md } })).toBe(false);
		expect(openApiHint('description', undefined)).toEqual({
			format: 'markdown'
		});
		expect(openApiHint('summary', undefined)).toBeUndefined();
		// A hint of the reader's own wins.
		expect(openApiHint('description', { format: 'text' })).toEqual({
			format: 'text'
		});
	});
});
