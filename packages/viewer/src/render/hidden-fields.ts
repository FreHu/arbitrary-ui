import type { Path } from '@arbitrary-ui/core/infer/aui';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { keyLabel, prefixNeeded } from '@arbitrary-ui/core/infer/keys';
import { choiceBase } from '../document/view-choices.svelte';
import { optionsAt, type RenderSettings } from './context';

/** Holds a field of an object the options hide: its key, and its name as it would show. */
export interface HiddenField {
	key: string;
	label: string;
}

/** Holds an object with fields the options hide, for a menu to bring them back. */
export interface HiddenIn {
	/** Holds the object's path. */
	at: Path;
	fields: HiddenField[];
}

/** Lists the fields of the object at `path` the options hide, in its order; none for any other value. */
export function hiddenFieldsOf(
	s: RenderSettings,
	value: unknown,
	path: Path
): HiddenField[] {
	if (!isPlainObject(value)) return [];
	const keys = Object.keys(value);
	const hidden = keys.flatMap((key) => {
		const own = optionsAt(s, [...path, key]);
		return own?.hidden ? [{ key, own }] : [];
	});
	if (!hidden.length) return [];
	const keepPrefix = prefixNeeded(keys);
	return hidden.map(({ key, own }) => ({
		key,
		label: keyLabel(key, s.format, own.label, keepPrefix.has(key))
	}));
}

/** Shows the hidden field at `path` again, in every item of the list it is in. */
export const showField = (s: RenderSettings, path: Path) =>
	s.choices?.setUnless(true, path, 'hidden', false, choiceBase(s));
