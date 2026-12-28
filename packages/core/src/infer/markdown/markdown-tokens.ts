// Micromark tokenizer with CommonMark, GFM, callouts, and wiki-links.
import { parse, postprocess, preprocess } from 'micromark';
import { gfmAutolinkLiteral } from 'micromark-extension-gfm-autolink-literal';
import { gfmFootnote } from 'micromark-extension-gfm-footnote';
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item';
import type { Extension } from 'micromark-util-types';
import { calloutContainers } from './callout-containers';
import { wikiLinks } from './wiki-links';
import { writtenTagsSyntax } from './written-tags';

/** Lists the syntax extensions the markdown `text` is read with, a plugin's `extra` last. */
export const markdownSyntax = (
	text: string,
	extra: Extension[] = []
): Extension[] => [
	writtenTagsSyntax(text),
	gfmTable(),
	gfmStrikethrough(),
	gfmTaskListItem(),
	gfmAutolinkLiteral(),
	gfmFootnote(),
	calloutContainers(),
	wikiLinks(),
	...extra
];

/** Splits `text` into micromark's tokens (its events), read with markdownSyntax. */
export const markdownTokens = (text: string, extra: Extension[] = []) =>
	postprocess(
		parse({ extensions: markdownSyntax(text, extra) })
			.document()
			.write(preprocess()(text, undefined, true))
	);
