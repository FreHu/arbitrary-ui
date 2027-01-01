// Names the forms a schema's `oneOf` offers a value, for the reader (variants.ts in core finds them).
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { type Path, optionsAt } from '@arbitrary-ui/core/infer/aui';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import { sharedWording, withValue } from '@arbitrary-ui/core/infer/values';
import type { Branch } from '@arbitrary-ui/core/infer/schema/variants';
import { type RenderSettings } from './context';
import type { VariantAt } from './schema-index';
import { own as ownEntry } from '@arbitrary-ui/core/infer/record';

/** Finds a field no other branch has, which tells a branch apart where nothing names it. */
const ownField = (branches: Branch[], i: number) =>
	branches[i].fields.find((f) =>
		branches.every((o, j) => j === i || !o.fields.includes(f))
	);

/** Tells whether only its position names a branch ("Form 2"). */
export const isUnnamed = (branches: Branch[], i: number) => {
	const b = branches[i];
	return !b.title && !b.tag && !b.ref && ownField(branches, i) === undefined;
};

/**
 * Names each branch by what says most about it: its title; the value its tag field holds there
 * (`type: "card"`, named as options name that field's values); the definition it refers to
 * (`BankTransfer`); a field no other branch has; else its position.
 */
export function branchNames(
	s: RenderSettings,
	path: Path,
	branches: Branch[]
): string[] {
	const label = (key: string) =>
		keyLabel(key, s.format, optionsAt(s, [...path, key])?.label);
	return branches.map((b, i) => {
		if (b.title) return b.title;
		if (b.tag) {
			const values = optionsAt(s, [...path, b.tag.key])?.values;
			const named = ownEntry(values ?? {}, b.tag.value);
			if (named === undefined) return keyLabel(b.tag.value, s.format);
			return sharedWording(values, named)
				? withValue(named, b.tag.value)
				: named;
		}
		if (b.ref) return keyLabel(b.ref, s.format);
		const own = ownField(branches, i);
		if (own) return label(own);
		return t('variants.form', { n: i + 1 });
	});
}

/** Finds the one branch the value matches; returns undefined when it matches none or several. */
export const openBranch = (v: VariantAt) =>
	v.matched.length === 1 ? v.matched[0] : undefined;
