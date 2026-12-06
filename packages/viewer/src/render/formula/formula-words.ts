// Words for what the formula parser and checker report: a mistake, said with what to write instead.
import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type {
	SyntaxCode,
	SyntaxProblem
} from '@arbitrary-ui/core/infer/formula/syntax';
import type { MessageArgs } from '@arbitrary-ui/core/i18n/message-args';
import { formatCount } from '@arbitrary-ui/core/i18n/intl';
import type { FormulaNote } from '@arbitrary-ui/core/infer/formula/check';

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

/** Says what would go wrong in a formula, and what to write instead where the checker knows. */
export function noteText(n: FormulaNote, locale?: string): string {
	const d = n.detail;
	const name = d.name ?? '';
	switch (n.code) {
		case 'unknown_field':
			return d.suggestion
				? t('formula.noFieldSuggest', { name, suggestion: d.suggestion })
				: t('formula.noField', { name });
		case 'unknown_function':
			return d.suggestion
				? t('formula.noFunctionSuggest', { name, suggestion: d.suggestion })
				: t('formula.noFunction', { name });
		case 'excel_function':
			return t('formula.excelFunction', { name, write: d.write });
		case 'list_needs_brackets':
			return t('formula.listNeedsBrackets', { name });
		case 'not_a_condition':
			return t('formula.notCondition', { kind: d.kind as ConditionKind });
		case 'join_text':
			return t('formula.joinText', { kind: d.kind as JoinKind });
		case 'moment_and_day':
			return t('formula.momentAndDay');
		case 'wrong_kinds':
			return t('formula.textArithmetic', { op: d.op });
		case 'case_only': {
			const count = Number(d.count);
			return t('formula.caseOnly', {
				written: d.written,
				value: d.value,
				count,
				n: formatCount(count, locale)
			});
		}
		case 'arity':
			return t('formula.arity', { name });
		case 'all_needs_condition':
			return t('formula.allNeedsCondition');
		case 'since_inside':
			return t('formula.sinceInside');
		case 'pattern_not_written':
			return t('formula.patternNotWritten');
		case 'unsafe_pattern':
			return t('formula.unsafePattern');
	}
}

type Kind = MessageArgs['formula.kind']['kind'];
type JoinKind = MessageArgs['formula.joinText']['kind'];
type ConditionKind = MessageArgs['formula.notCondition']['kind'];

/** Names what a field holds, for the suggestions list; a kind the message doesn't know reads as "any". */
export const kindText = (kind: string) =>
	t('formula.kind', { kind: kind as Kind });
