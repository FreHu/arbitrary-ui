// Gives what a markdown file's HTML says in the reader's language, beside the file's own text: the page's
// (Markdown.svelte), and its plain copy's (export/plain-markdown.ts).
import {
	DRAWN_FENCES,
	type DrawnFence,
	type MarkdownHtmlOptions
} from '@arbitrary-ui/core/infer/markdown';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';

/** Names what a fenced block of a format other tools draw is ("Mermaid diagram"); undefined for any other. */
export function drawnFence(lang: string): string | undefined {
	const lower = lang.toLowerCase();
	return (DRAWN_FENCES as readonly string[]).includes(lower)
		? t('value.markdownFence', {
				lang: lower.replace('-', '') as Exclude<DrawnFence, 'vega-lite'>
			})
		: undefined;
}

/** Gives the words of task lists, callouts and footnotes. */
export const markdownWords = (): Pick<
	MarkdownHtmlOptions,
	'tasks' | 'calloutTitle' | 'footnotes'
> => ({
	tasks: {
		done: t('value.markdownTaskDone'),
		open: t('value.markdownTaskOpen')
	},
	calloutTitle: (kind) => t('value.markdownCallout', { kind }),
	footnotes: {
		label: t('value.markdownFootnotes'),
		backLabel: (note, citation) =>
			citation > 1
				? t('value.markdownFootnoteBackAgain', {
						n: String(note + 1),
						m: String(citation)
					})
				: t('value.markdownFootnoteBack', { n: String(note + 1) })
	}
});
