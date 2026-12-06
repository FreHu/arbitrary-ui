// Words for what the formula parser reports: a mistake in the text, said with what to write instead.
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type {
	SyntaxCode,
	SyntaxProblem
} from '@arbitrary-ui/core/infer/formula/syntax';
import type { MessageArgs } from '@arbitrary-ui/core/i18n/message-args';

/** Names the message of each mistake that needs no values. */
const PLAIN: Partial<Record<SyntaxCode, PlainKey>> = {
	unclosedText: 'formula.unclosedText',
	unclosedName: 'formula.unclosedName',
	emptyName: 'formula.emptyName',
	assign: 'formula.assign',
	notEquals: 'formula.notEquals',
	ampersand: 'formula.ampersand',
	singleBar: 'formula.singleBar'
};

/** Says what's wrong in a formula's text, and what to write instead where the parser knows. */
export function syntaxText(p: SyntaxProblem): string {
	const found = p.found ?? '';
	const write = p.write ?? '';
	switch (p.code) {
		case 'expected':
			if (write === 'value') return t('formula.expectedValue');
			if (write === 'name') return t('formula.expectedName');
			return t('formula.expected', { write });
		case 'unexpected':
			return t('formula.unexpected', { found });
		case 'strictEquals':
			return t('formula.strictEquals', { write });
		case 'wordOperator':
			return t('formula.wordOperator', { write, found });
		default:
			return t(PLAIN[p.code]!);
	}
}

type Kind = MessageArgs['formula.kind']['kind'];

/** Names what a field holds, for the suggestions list; a kind the message doesn't know reads as "any". */
export const kindText = (kind: string) =>
	t('formula.kind', { kind: kind as Kind });
