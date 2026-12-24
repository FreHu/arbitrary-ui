// Words what a page says above a decoded token: whether it still counts, and that its signature isn't
// checked, so that nobody takes what it says for proof.
import { t } from '../i18n/language.svelte';
import type { Translate } from '../i18n/index';
import type { Path } from '../infer/aui';
import type { Token } from '../infer/formats/token';
import { valueAt } from '../infer/guards';
import type { FormatOptions } from '../infer/values';
import { formatDate, relativeTime } from '../infer/values/dates';

/** Says what a token's contents are worth. */
export const tokenProof = ({ kind }: Token, translate: Translate = t): string =>
	translate(
		kind === 'unsigned' ? 'document.tokenUnsigned' : 'document.tokenUnchecked'
	);

/** Says whether the token still counts at `now`, in ms; undefined where its times can't be told. */
export function tokenTime(
	{ expires, starts }: Token,
	now: number,
	o: FormatOptions
): string | undefined {
	const when = (ms: number) => relativeTime(new Date(ms), now, o.locale);
	if (typeof expires === 'number' && expires <= now)
		return t('document.tokenExpired', { when: when(expires) });
	if (starts !== undefined && starts > now)
		return t('document.tokenStarts', {
			date: formatDate(new Date(starts), true, o)
		});
	if (expires === null) return t('document.tokenNoExpiry');
	return expires === undefined
		? undefined
		: t('document.tokenExpires', { when: when(expires) });
}

/**
 * Leaves out the times that `value`, what a reader is given of the token, doesn't hold: a mask hides
 * them in the note too. `at` is where `value` sits in the token.
 */
export function tokenShown(token: Token, value: unknown, at: Path = []): Token {
	const held = (claim: string) => {
		const full = ['payload', claim];
		return (
			at.every((step, i) => step === full[i])
			&& typeof valueAt(value, full.slice(at.length)) === 'number'
		);
	};
	return {
		kind: token.kind,
		expires: token.expires === null || held('exp') ? token.expires : undefined,
		starts: held('nbf') ? token.starts : undefined
	};
}
