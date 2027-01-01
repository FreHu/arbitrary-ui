// Finds the code a name typed by the reader stands for, in a column whose values the `values` option names.
import { withValue } from './values';

/**
 * Finds the code `typed` names, whatever its capitals: `AT` for "austria". Undefined where it is a code itself, which
 * wins over another's name, where it names none, and where several share the name: "Paid · PD", as a cell shows one
 * of those, still says which.
 */
export function codeNamed(
	values: Readonly<Record<string, string>>,
	typed: string
): string | undefined {
	const text = typed.trim();
	if (!text || Object.hasOwn(values, typed) || Object.hasOwn(values, text))
		return undefined;
	const codes = Object.entries(values);
	const plain = (s: string) => s.normalize().toLowerCase();
	for (const same of [
		(name: string) => name === text,
		(name: string) => plain(name) === plain(text)
	]) {
		const named = codes.filter(([, name]) => same(name));
		if (named.length) return named.length === 1 ? named[0][0] : undefined;
	}
	return codes.find(
		([code, name]) => plain(withValue(name, code)) === plain(text)
	)?.[0];
}
