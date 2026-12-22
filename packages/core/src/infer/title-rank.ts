// Rates how well a field names the object it is on, by the words of its key.
import { keyWords } from './keys';

const NAME_WORDS = new Set([
	'name',
	'title',
	'label',
	'heading',
	'subject',
	'summary',
	'caption'
]);
const HANDLE_WORDS = new Set(['username', 'login', 'handle', 'email', 'slug']);
const CODE_WORDS = new Set([
	'number',
	'no',
	'nr',
	'code',
	'sku',
	'ref',
	'reference',
	'serial'
]);
const ID_WORDS = new Set(['id', 'uuid', 'guid', 'key']);
const CATEGORY_WORDS = new Set([
	'method',
	'type',
	'kind',
	'category',
	'plan',
	'tier',
	'role'
]);

const PLACE_WORDS = new Set([
	'position',
	'pos',
	'index',
	'idx',
	'row',
	'ordinal',
	'sequence',
	'seq',
	'line'
]);
const ORDER_WORDS = new Set(['order', 'number', 'no', 'nr']);

/**
 * Tells whether a field's name says where its object stands among others, not which one it is:
 * `position`, `lineNumber`, `sortOrder`. An `orderNumber` or a `rowId` names the object itself.
 */
export function namesPlace(key: string): boolean {
	const words = keyWords(key);
	const last = words.at(-1) ?? '';
	const before = words.at(-2) ?? '';
	if (PLACE_WORDS.has(last)) return true;
	return (
		ORDER_WORDS.has(last)
		&& (PLACE_WORDS.has(before)
			|| (last === 'order' && ['sort', 'display'].includes(before)))
	);
}

/**
 * Rates how well a field names its object, by the last word of its key: a name beats a handle beats a
 * human-facing code (`orderNumber`) beats a bare id beats a category (`method`). 0 = not a title.
 */
export function titleRank(key: string): number {
	const last = keyWords(key).at(-1) ?? '';
	if (NAME_WORDS.has(last)) return 5;
	if (HANDLE_WORDS.has(last)) return 4;
	if (CODE_WORDS.has(last)) return 3;
	if (ID_WORDS.has(last)) return 2;
	if (CATEGORY_WORDS.has(last)) return 1;
	return 0;
}
