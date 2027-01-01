// Turns --compute into options: formulas a script or an agent gives without an aui file.
import { matches, parsePattern } from '@arbitrary-ui/core/infer/aui';
import { eachBranch } from '@arbitrary-ui/core/infer/drop-fields';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { parseJson, stringify } from '@arbitrary-ui/core/infer/json';
import { setOwn } from '@arbitrary-ui/core/infer/record';

/** Tells whether the data has an empty list, at the place `table` names where it is given: a table with no items today. */
export function hasEmptyList(value: unknown, table?: string): boolean {
	const asked = table === undefined ? undefined : parsePattern(table);
	let found = false;
	eachBranch(value, (v, path) => {
		if (!Array.isArray(v) || v.length) return;
		found ||= table === undefined || (!!asked && matches(asked, path));
	});
	return found;
}

/**
 * Lays --compute name=formula over the options' text, on the table `at` names (`$`, `$.data.orders`),
 * over the formulas the options already give it. Without the flag, returns the text as it is.
 */
export function withFormulaFlags(
	auiText: string | undefined,
	compute: readonly string[] | undefined,
	at = '$'
): string | undefined {
	if (!compute?.length) return auiText;
	const options = auiText === undefined ? {} : parseJson(auiText);
	if (!isPlainObject(options))
		throw new Error(
			'--options: an aui file is an object keyed by field name or path.'
		);
	const table = isPlainObject(options[at]) ? options[at] : {};
	const formulas = isPlainObject(table.compute) ? { ...table.compute } : {};
	for (const flag of compute) {
		const eq = flag.indexOf('=');
		if (eq < 1)
			throw new Error(
				`--compute ${flag}? Write it as name=formula, such as total=price*qty.`
			);
		setOwn(formulas, flag.slice(0, eq).trim(), flag.slice(eq + 1));
	}
	return stringify({ ...options, [at]: { ...table, compute: formulas } });
}
