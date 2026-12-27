import { EACH, pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
import { REST } from '@arbitrary-ui/core/infer/shape';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import type { Field } from '@arbitrary-ui/core/infer/structure';

/** Describes a first option or rule offered over an empty editor tab: what it does, and its text. */
export interface Starter {
	label: string;
	/** Holds the text shown on its button, one line. */
	shown: string;
	/** Holds the text the tab takes when it's picked. */
	text: string;
}

/** Holds the places in a document a starter can name, the first of each kind met. */
interface Places {
	/** Holds the first list of objects: its path and its first columns. */
	table?: { path: Path; columns: string[] };
	/** Holds a table's first column of amounts, by name: numbers, under a name that isn't an id's. */
	amount?: string;
	/** Holds the first field of an object outside any list, holding a plain value. */
	field?: string;
}

/** Matches a name that holds an id, whose numbers nobody totals: `id`, `orderId`, `order_id`. */
const ID_NAME = /(^|_)id$|[a-z]Id$/i;

/** Limits how far the walk looks: a starter needs the first places, not every one. */
const MAX_FIELDS = 200;

/** Finds the first places of each kind in the document's structure. */
function placesIn(root: Field): Places {
	const found: Places = {};
	let seen = 0;
	const walk = (f: Field, path: Path, inList: boolean) => {
		if (seen++ > MAX_FIELDS) return;
		const item = f.list?.item;
		if (item?.object && item.object.fields.size >= 2)
			found.table ??= {
				path,
				columns: [...item.object.fields.keys()].slice(0, 3)
			};
		if (item) walk(item, [...path, EACH], true);
		for (const [k, sub] of f.object?.fields ?? []) {
			const plain = !sub.object && !sub.list && !sub.map;
			if (
				plain
				&& inList
				&& sub.values.number
				&& !sub.values.string
				&& !ID_NAME.test(k)
			)
				found.amount ??= k;
			if (plain && !inList) found.field ??= k;
			walk(sub, [...path, k], inList);
		}
	};
	walk(root, [], false);
	return found;
}

/** Writes an aui file holding one option: its text for the tab, and what its button shows. */
function auiStarter(
	label: string,
	key: string,
	option: Record<string, unknown>
): Starter {
	const value = (v: unknown) =>
		Array.isArray(v)
			? `[${v.map((x) => stringify(x)).join(', ')}]`
			: stringify(v);
	const fields = Object.entries(option)
		.map(([k, v]) => `${stringify(k)}: ${value(v)}`)
		.join(', ');
	return {
		label,
		shown: `${stringify(key)}: { ${fields} }`,
		text: `${stringify({ [key]: option }, 2)}\n`
	};
}

/** Offers a first option or two for the aui file, each naming this document's own fields. */
export function auiStarters(root: Field | undefined): Starter[] {
	if (!root) return [];
	const at = placesIn(root);
	const starters: Starter[] = [];
	if (at.table)
		starters.push(
			auiStarter(t('app.starterColumns'), pathPattern(at.table.path), {
				columns: [...at.table.columns, REST]
			})
		);
	if (at.amount)
		starters.push(
			auiStarter(t('app.starterTotal'), at.amount, { aggregate: 'sum' })
		);
	const hide = at.field ?? at.table?.columns.at(-1);
	if (hide)
		starters.push(auiStarter(t('app.starterHidden'), hide, { hidden: true }));
	if (at.field)
		starters.push(
			auiStarter(t('app.starterDescription'), at.field, { description: '…' })
		);
	return starters.slice(0, 3);
}

/** Offers a first rule or two for the CSS tab, each naming this document's own fields. */
export function cssStarters(root: Field | undefined): Starter[] {
	if (!root) return [];
	const at = placesIn(root);
	const rule = (label: string, css: string): Starter => ({
		label,
		shown: css,
		text: `${css}\n`
	});
	const starters: Starter[] = [];
	if (at.field)
		starters.push(
			rule(
				t('app.starterBold'),
				`[data-key=${stringify(at.field)}] .au-value { font-weight: 600; }`
			),
			rule(t('app.starterLabels'), '.au-label { color: var(--color-ink); }')
		);
	const column = at.table?.columns[0];
	if (column)
		starters.push(
			rule(
				t('app.starterBoldColumn'),
				`.au-td[data-key=${stringify(column)}] { font-weight: 600; }`
			)
		);
	return starters.slice(0, 3);
}
