// Turns --compute into options: formulas a script or an agent gives without an aui file.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { parseJson, stringify } from '@arbitrary-ui/core/infer/json';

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
		formulas[flag.slice(0, eq).trim()] = flag.slice(eq + 1);
	}
	return stringify({ ...options, [at]: { ...table, compute: formulas } });
}
