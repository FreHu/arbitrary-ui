// Says why nothing is exported of a data file that doesn't read, for every host that exports.
import { t } from '../i18n/language.svelte';
import { jsonErrorAt } from '../infer/aui-edit';
import { lineNumberAt } from '../infer/lines';

/**
 * Says that `file` doesn't read, so nothing was exported, with the line where it stops reading `text`, as
 * far as its parser's message `error` or the JSON in it tells.
 */
export function unreadDocument(file: string, error: string, text = ''): string {
	// V8 names no line in some of its JSON messages, and quotes the text, where another "line 3" may stand.
	const at = text && error.includes('JSON') ? jsonErrorAt(text) : undefined;
	const line =
		at === undefined
			? Number(
					/\bline (\d+)|^(\d+):\d+/.exec(error)?.slice(1).find(Boolean) ?? 0
				)
			: lineNumberAt(text, at);
	return t('app.exportInvalid', { file, line });
}
