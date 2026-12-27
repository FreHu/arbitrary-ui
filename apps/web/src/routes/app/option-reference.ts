import { stringify } from '@arbitrary-ui/core/infer/json';

/** Holds what the options reference reads of one option in the aui file's schema. */
export interface OptionEntry {
	markdownDescription?: string;
}

/** Puts the line of `value` in the option's list of values in bold, when the description lists it. */
export function markedValue(e: OptionEntry, value: unknown): OptionEntry {
	const line = `- \`${stringify(value)}\`:`;
	const md = e.markdownDescription;
	if (value === undefined || !md?.includes(line)) return e;
	return {
		...e,
		markdownDescription: md.replace(line, `- **\`${stringify(value)}\`**:`)
	};
}
