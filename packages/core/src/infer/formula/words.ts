// Words for what the formula parser and checker report: a mistake, said with what to write instead.
import { NUMERIC_STRING } from '../guards';
import type { PlainKey } from '../../i18n/index';
import { t } from '../../i18n/language.svelte';
import type { SyntaxCode, SyntaxProblem } from './syntax';
import type { MessageArgs } from '../../i18n/message-args';
import { formatCount } from '../../i18n/intl';
import type { FormulaNote } from './check';
import type { FormulaError } from './compile';
import type { FormulaProblem } from './table';
import { readAmount } from '../values/numerals';
import { unitLabel } from '../values/units';
import type { FormulaFault } from './values';

/** Names the message of each mistake that needs no values. */
const PLAIN: Partial<Record<SyntaxCode, PlainKey>> = {
	unclosedText: 'formula.unclosedText',
	unclosedName: 'formula.unclosedName',
	emptyName: 'formula.emptyName',
	assign: 'formula.assign',
	notEquals: 'formula.notEquals',
	ampersand: 'formula.ampersand',
	singleBar: 'formula.singleBar',
	tooLong: 'formula.tooLong',
	tooDeep: 'formula.tooDeep'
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
			if (d.twoWays) return twoWaysText(d.twoWays, d.field);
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

/**
 * Says that a value could be two numbers, and what to write for each: `field` is the part of the formula
 * that gave it. One cut short, or a list whose items hold it, can't be written out.
 */
function twoWaysText(value: string, field?: string): string {
	const amount = readAmount(value);
	if (amount?.twoWays === undefined)
		return t('formula.numberUnread', { value });
	const mark = amount.group!;
	const readings = {
		whole: value.replace(mark, ''),
		decimal: value.replace(mark, '.')
	};
	if (amount.group === '.')
		return t('formula.dotTwoWays', {
			value,
			...readings,
			decimal: String(amount.twoWays)
		});
	const both = { value, ...readings };
	if (!field || field.includes('…') || field.includes('['))
		return t('formula.twoWaysInside', both);
	return t('formula.twoWays', {
		...both,
		writeWhole: `replace(${field}, ',', '')`,
		writeDecimal: `replace(${field}, ',', '.')`
	});
}

/** Says why a formula failed for an item. */
export function faultText(f: FormulaFault): string {
	const d = f.detail;
	switch (f.code) {
		case 'different_currencies':
			return t('formula.differentCurrencies', { left: d.left, right: d.right });
		case 'different_units':
			return t('formula.differentUnits', {
				leftField: d.leftField,
				left: unitLabel(d.left),
				rightField: d.rightField,
				right: unitLabel(d.right)
			});
		case 'not_whole_days':
			return t('formula.wholeDays');
		case 'times_percent':
			return d.write
				? t('formula.timesPercent', { field: d.field, write: d.write })
				: t('formula.timesPercentMixed', { field: d.field });
		case 'calendar_length':
			return t('formula.calendarLength');
		case 'too_large':
			return t('formula.tooLarge');
		case 'divide_by_zero':
			return t('formula.divideByZero');
		case 'not_a_list':
			return d.field
				? t('formula.notAListIn', {
						field: d.field,
						found: d.found as NotListKind
					})
				: t('formula.notAList', { found: d.found as NotListKind });
		case 'join_text':
			return t('formula.joinText', { kind: d.found as JoinKind });
		case 'list_needs_brackets':
			return t('formula.listNeedsBrackets', { name: d.name ?? '' });
		case 'not_a_condition':
			return t('formula.notCondition', { kind: d.found as ConditionKind });
		case 'moment_and_day':
			return t('formula.momentAndDay');
		case 'wrong_kinds': {
			if (d.twoWays) {
				const part =
					d.side === 'right' ? d.rightField : (d.leftField ?? d.field);
				return twoWaysText(d.twoWays, d.inside ? undefined : part);
			}
			if (d.right) {
				const kinds = {
					op: d.op ?? '',
					left: d.left as FoundKind,
					right: d.right as FoundKind
				};
				if (!d.leftField || !d.rightField)
					return t('formula.wrongKinds', kinds);
				const text = t('formula.wrongKindsOf', {
					...kinds,
					leftField: d.leftField,
					rightField: d.rightField
				});
				const instead = writeInstead(d);
				return instead ? `${text}. ${instead}` : text;
			}
			const needs = {
				op: d.op ?? '',
				needs: (d.needs ?? 'other') as NeededKind,
				found: (d.left ?? 'other') as FoundKind
			};
			return d.field
				? t('formula.needsKindIn', { ...needs, field: d.field })
				: t('formula.needsKind', needs);
		}
	}
}

/** Says why a formula can't run at all: a mistake in its text, or what compiling refused. */
export function errorText(
	e: FormulaError | { code: 'column_exists' | 'no_column' },
	name: string
): string {
	switch (e.code) {
		case 'syntax':
			return 'problem' in e && e.problem ? syntaxText(e.problem) : '';
		case 'column_exists':
			return t('formula.columnExists', { name });
		case 'no_column':
			return t('formula.noColumn', { name });
		default:
			return noteText({
				code: e.code,
				start: 0,
				end: 0,
				detail: 'name' in e && e.name ? { name: e.name } : {}
			});
	}
}

/** Words what went wrong with a column's formula, for its chip above the table; empty when nothing did. */
export function problemText(p: FormulaProblem, what: string): string {
	if (p.error)
		return t('formula.problem', { what, message: errorText(p.error, p.name) });
	if (p.stopped) return t('formula.stopped', { what });
	// A field no column has is why it gives nothing: said before the items it failed for.
	if (p.unknown?.length)
		return t('formula.problem', {
			what,
			message: p.unknown
				.map(({ name, suggestion }) =>
					noteText({
						code: 'unknown_field',
						start: 0,
						end: 0,
						detail: suggestion ? { name, suggestion } : { name }
					})
				)
				.join('; ')
		});
	if (p.lost && !p.example)
		return t('formula.problem', {
			what,
			message: t('formula.lostUnit', p.lost)
		});
	if (!p.example) return '';
	// The example's message counts only the items that failed the same way; the rest are said apart.
	const alike = {
		what,
		message: faultText(p.example.fault),
		n: String(p.alike),
		count: p.alike
	};
	const others = p.failed - p.alike;
	return others > 0
		? t('formula.problemItemsMore', {
				...alike,
				others: String(others),
				more: others
			})
		: t('formula.problemItems', alike);
}

type Kind = MessageArgs['formula.kind']['kind'];
type JoinKind = MessageArgs['formula.joinText']['kind'];
type ConditionKind = MessageArgs['formula.notCondition']['kind'];
type FoundKind = MessageArgs['formula.needsKind']['found'];
type NeededKind = MessageArgs['formula.needsKind']['needs'];
type NotListKind = MessageArgs['formula.notAList']['found'];

/** Names what a field holds, for the suggestions list; a kind the message doesn't know reads as "any". */
export const kindText = (kind: string) =>
	t('formula.kind', { kind: kind as Kind });

/** Says what to write where a number stands beside a length or an amount; undefined where nothing is sure to help. */
function writeInstead(d: Record<string, string>): string | undefined {
	const number = d.left === 'number' ? d.leftField : d.rightField;
	const other = d.left === 'number' ? d.right : d.left;
	if (d.left !== 'number' && d.right !== 'number') return undefined;
	const written = NUMERIC_STRING.test(number);
	if (d.op === '/' && d.right === 'duration')
		return t('formula.divideByLength', { length: d.rightField });
	if (other === 'duration' && written)
		return t('formula.lengthNeedsUnit', { number });
	if (other === 'money' && written && ['+', '-', 'sum', 'avg'].includes(d.op))
		return t('formula.amountsInTwoScales', { number });
	if (other !== 'money') return undefined;
	const name = d.column ?? (/^[\p{L}_]\w*$/u.test(number) ? number : undefined);
	const currency = name && t('formula.amountNeedsCurrency', { name });
	const perPiece = d.write && t('formula.writePerPiece', { formula: d.write });
	if (d.columns && !currency)
		return [t('formula.columnNeedsCurrency', { part: number }), perPiece]
			.filter(Boolean)
			.join('. ');
	return [currency, perPiece].filter(Boolean).join('. ') || undefined;
}
