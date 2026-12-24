// Words what a page says above a decoded token: whether it still counts, and that its signature isn't
// checked, so that nobody takes what it says for proof.
import { t } from '../i18n/language.svelte';
import type { PlainKey, Translate } from '../i18n/index';
import type { Path } from '../infer/aui';
import type { Token } from '../infer/formats/token';
import { valueAt } from '../infer/guards';
import type { FormatOptions } from '../infer/values';
import { formatDate, relativeTime } from '../infer/values/dates';

const PROOF = {
	signed: 'document.tokenUnchecked',
	unsigned: 'document.tokenUnsigned',
	encrypted: 'document.tokenEncrypted'
} as const satisfies Record<Token['kind'], PlainKey>;

/** Says what a token's contents are worth. */
export const tokenProof = ({ kind }: Token, translate: Translate = t): string =>
	translate(PROOF[kind]);

/** Holds a token among files compared, by the name it has there. */
export interface NamedToken {
	name: string;
	token: Token;
}

/** Says what the contents of a token are worth, and that some are missing where its text stops partway. */
export const tokenWorth = (token: Token, translate: Translate = t): string =>
	[
		...(token.cut ? [translate('document.tokenCut')] : []),
		tokenProof(token, translate)
	].join(' ');

/** Says what tokens compared are worth, a sentence for all where it is the same of each, else a line for each. */
export function tokensNote(tokens: readonly NamedToken[]): string[] {
	const alike = tokens.every(
		({ token }) => token.kind === 'signed' && !token.cut
	);
	return alike && tokens.length > 1
		? [t('document.tokensUnchecked')]
		: tokens.map(({ name, token }) => `${name}: ${tokenWorth(token)}`);
}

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
		...token,
		expires: token.expires === null || held('exp') ? token.expires : undefined,
		starts: held('nbf') ? token.starts : undefined
	};
}
