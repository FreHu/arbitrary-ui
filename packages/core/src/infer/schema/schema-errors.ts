// Words a schema error (validate.ts) in the reader's language: what the schema expects at the value.
import { listOf, t } from '../../i18n/language.svelte';
import type { SchemaError } from './validate';
import { isPlainObject } from '../guards';
import { stringify } from '../json';

/** Limits the allowed values named; past it, the list ends in "…". */
const MAX_NAMED = 8;

const TYPES = {
	array: 'schemaError.typeArray',
	boolean: 'schemaError.typeBoolean',
	integer: 'schemaError.typeInteger',
	null: 'schemaError.typeNull',
	number: 'schemaError.typeNumber',
	object: 'schemaError.typeObject',
	string: 'common.text'
} as const;

const typeName = (type: unknown) =>
	typeof type === 'string' && Object.hasOwn(TYPES, type)
		? t(TYPES[type as keyof typeof TYPES])
		: String(type);

/** Writes an allowed value for the reader: text quoted, anything else as JSON. */
const allowedValue = (v: unknown) =>
	typeof v === 'string' ? t('common.quoted', { value: v }) : stringify(v);

function allowed(values: unknown[]): string {
	const named = values.slice(0, MAX_NAMED).map(allowedValue);
	if (values.length > MAX_NAMED) named.push('…');
	return listOf(named, 'disjunction');
}

/** Names the required fields an object leaves out, for its title: “id” and “status”. */
export const missingFieldsText = (keys: string[]) =>
	t('schemaError.missingFields', {
		fields: listOf(
			keys.map((value) => t('common.quoted', { value })),
			'conjunction'
		),
		count: keys.length
	});

/** Names a required column a table's rows leave out, for its header, saying how many rows lack it. */
export const missingColumnText = (key: string, rows: number) =>
	t('schemaError.missingColumn', {
		column: t('common.quoted', { value: key }),
		count: rows
	});

const isCount = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= 0;

export function schemaErrorText(e: SchemaError): string {
	const x = e.expected;
	switch (e.keyword) {
		case 'type':
			if (x === undefined) break;
			return t('schemaError.type', {
				expected: listOf(
					(Array.isArray(x) ? x : [x]).map(typeName),
					'disjunction'
				),
				actual: typeName(e.actual)
			});
		case 'enum':
			if (Array.isArray(x))
				return t('schemaError.enum', { allowed: allowed(x) });
			break;
		case 'const':
			return t('schemaError.enum', { allowed: allowed([x]) });
		case 'minimum':
		case 'maximum':
		case 'exclusiveMinimum':
		case 'exclusiveMaximum':
			// Draft 4 writes an exclusive bound as `true` beside `minimum`: its error is the bound's.
			if (typeof x === 'number')
				return t(`schemaError.${e.keyword}`, { limit: x });
			break;
		case 'multipleOf':
			if (typeof x === 'number')
				return t('schemaError.multipleOf', { step: x });
			break;
		case 'contains':
			// A rule that is a value, or some, is said by them.
			if (isPlainObject(x) && 'const' in x)
				return t('schemaError.containsValue', { allowed: allowed([x.const]) });
			if (isPlainObject(x) && Array.isArray(x.enum))
				return t('schemaError.containsValue', { allowed: allowed(x.enum) });
			return t('schemaError.contains');
		case 'propertyNames':
			return t('schemaError.propertyNames');
		case 'minContains':
		case 'maxContains':
		case 'minLength':
		case 'maxLength':
		case 'minItems':
		case 'maxItems':
		case 'minProperties':
		case 'maxProperties':
			if (isCount(x)) return t(`schemaError.${e.keyword}`, { count: x });
			break;
		case 'pattern':
			if (typeof x === 'string')
				return t('schemaError.pattern', { pattern: x });
			break;
		case 'format':
			if (typeof x === 'string') return t('schemaError.format', { format: x });
			break;
		case 'required':
			return t('schemaError.required');
		case 'false':
			return t('schemaError.noField');
		case 'anyOf':
			return t('schemaError.anyOf');
		case 'oneOf':
			return t('schemaError.oneOf');
		case 'not':
			return t('schemaError.not');
		case 'uniqueItems':
			return t('schemaError.uniqueItems');
	}
	return t('schemaError.other', { keyword: e.keyword });
}
