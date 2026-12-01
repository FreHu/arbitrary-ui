// Splits markdown into micromark's tokens with the syntax every host reads: CommonMark, GitHub's
// additions, callout containers and note apps' [[links]], and a plugin's own syntax when given. Apart from markdown.ts so
// that a worker timing the reading (the viewer's markdown check) carries no more than this.
import { parse, postprocess, preprocess } from 'micromark';
import { gfmAutolinkLiteral } from 'micromark-extension-gfm-autolink-literal';
import { gfmFootnote } from 'micromark-extension-gfm-footnote';
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item';
import type { Extension } from 'micromark-util-types';
import { calloutContainers } from './callout-containers';
import { wikiLinks } from './wiki-links';

/** Lists the syntax extensions markdown is read with, a plugin's `extra` last. */
export const markdownSyntax = (extra: Extension[] = []): Extension[] => [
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
		parse({ extensions: markdownSyntax(extra) })
			.document()
			.write(preprocess()(text, undefined, true))
	);
