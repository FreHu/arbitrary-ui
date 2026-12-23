// Names what a comparison leaves out, for the notes that say so: without them, "No differences" claims more than
// was looked at.
import { formatCount } from '../i18n/intl';
import { listOf, t, uiLanguage } from '../i18n/language.svelte';

/** Names at most this many of what a comparison leaves out; the rest are counted. */
const NAMED = 8;

/** Lists names as a sentence says them, each once, the first few by name: "bool.rtl, dimen.gap and 3 more". */
export function namedLeftOut(all: readonly string[], named = NAMED): string {
	const names = [...new Set(all)];
	const shown = names.slice(0, named);
	const more = names.length - shown.length;
	if (more)
		shown.push(
			t('compare.leftOutMore', {
				n: formatCount(more, uiLanguage()),
				count: more
			})
		);
	return listOf(shown, 'conjunction');
}
