// Evaluates a safe Arbitrary UI formula once against the root document (`@`), returning the JSON
// value so the CLI can answer pipeline queries without eval or arbitrary JavaScript.
import {
	compileFormula,
	type FormulaError
} from '@arbitrary-ui/core/infer/formula/compile';
import { asData, FormulaFault } from '@arbitrary-ui/core/infer/formula/values';

function formatCompileError(formula: string, error: FormulaError): string {
	const name = error.name ? ` (${error.name})` : '';
	const caret = `${' '.repeat(error.start)}${'^'.repeat(Math.max(1, error.end - error.start))}`;
	return `expr: ${error.code}${name}\n  ${formula}\n  ${caret}`;
}

/**
 * Compiles and runs `formula` once against `value` (`@` is the root value; top-level keys of an
 * object are also in scope). Throws on syntax/compile errors or runtime `FormulaFault`s.
 */
export function evalRootFormula(
	formula: string,
	value: unknown,
	timeZone?: string
): unknown {
	const compiled = compileFormula(formula, { timeZone });
	if ('error' in compiled)
		throw new Error(formatCompileError(formula, compiled.error));
	try {
		return asData(compiled.run(value as Record<string, unknown>));
	} catch (e) {
		if (e instanceof FormulaFault)
			throw new Error(`expr: ${e.code} (${formula})`, { cause: e });
		throw e;
	}
}
