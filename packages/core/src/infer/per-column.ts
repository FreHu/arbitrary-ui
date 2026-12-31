import { uiLanguage } from '../i18n/language.svelte';
import type { FieldOptions } from './aui';
import { stringify } from './json';
import type { Row } from './shape';

/** Limits what a result may go by to what can be written into its key: a function would read as `null` there. */
type Given = string | number | boolean | FieldOptions | undefined;

/**
 * Keeps what `make` works out of a table's column: by its rows, which never change in place, then by the
 * column, everything else `make` is given, and the language of the UI's words. Whatever the result goes by has
 * to be an argument: a setting `make` reads by itself isn't in the key.
 */
export function perColumn<By extends Given[], T>(
	make: (rows: readonly Row[], column: string, ...by: By) => T
): typeof make {
	const known = new WeakMap<readonly Row[], Map<string, T>>();
	return (rows, column, ...by) => {
		let made = known.get(rows);
		if (!made) known.set(rows, (made = new Map()));
		const key = stringify([column, uiLanguage(), ...by]);
		const found = made.get(key);
		if (found !== undefined || made.has(key)) return found as T;
		const fresh = make(rows, column, ...by);
		made.set(key, fresh);
		return fresh;
	};
}
