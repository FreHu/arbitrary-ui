import type { Plugin } from '@arbitrary-ui/core/plugins';
import { messages } from './i18n/index';
import { mathHtml, mathSyntax } from './markdown-math';

/** Holds math's core half: reading formulas in markdown, which a host without the viewer leaves as code. */
export const mathCore = {
	name: 'math',
	messages,
	markdown: {
		syntax: mathSyntax,
		html: mathHtml,
		blocks: ['mathFlow']
	}
} satisfies Plugin;
