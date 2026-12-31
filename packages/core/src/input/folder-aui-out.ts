// Writes a folder's `aui.json` for an export (a page, a zip): only what applies to the files that go with it. The
// rest tells of the folder's other files, which their masks don't cover here: labels, values, names, comments.
import { auiReads } from '../infer/aui';
import {
	entriesOf,
	FILE_SETTINGS,
	matchOf,
	ROOT_KEY,
	schemaOf
} from '../infer/file-settings';
import { isPlainObject } from '../infer/guards';
import { parseJson, stringify } from '../infer/json';
import { setOwn } from '../infer/record';
import { onlyHiding, usedKeys, type DocumentUsing } from '../infer/used-keys';
import { matchesName } from './file-pattern';

/** Describes a file of the folder that goes: its name, what it holds as it goes, and the options that apply to it. */
export interface GoingFile extends DocumentUsing {
	name: string;
	/** Names it as it goes, where that is another name (XML with masks goes as JSON). */
	goesAs?: string;
}

/**
 * Writes the `aui.json` of a folder that holds `text` for the `files` of it that go: the keys one of them has, the
 * `files` entries for them, each naming them alone, and no comments. What hides a field stays whether one of them has it
 * or not (onlyHiding), in what is for them: the field's name is then all that is told of others. `hasSchema` tells whether a schema it names goes
 * too. Undefined where nothing is left.
 */
export function folderAuiFor(
	text: string,
	files: readonly GoingFile[],
	hasSchema: (written: string) => boolean
): string | undefined {
	const raw = text.trim() && auiReads(text) ? parseJson(text) : undefined;
	if (!isPlainObject(raw)) return undefined;
	/** Keeps of options what applies to `to`; `"$"` applies to each, without what says which files it is for. */
	const kept = (options: Record<string, unknown>, to: readonly GoingFile[]) => {
		const out: Record<string, unknown> = {};
		if (!to.length) return out;
		const schema = schemaOf(options);
		for (const [key, own] of Object.entries(options)) {
			if (key !== ROOT_KEY) {
				const goes = to.some((f) => usedKeys([key], f).size);
				const left = isPlainObject(own) ? onlyHiding(own) : undefined;
				const kept = goes ? own : left;
				if (kept !== undefined) setOwn(out, key, kept);
				continue;
			}
			if (!isPlainObject(own)) continue;
			const root = {
				...Object.fromEntries(
					Object.entries(own).filter(
						([setting]) => !Object.hasOwn(FILE_SETTINGS, setting)
					)
				),
				...(schema !== undefined && hasSchema(schema) && { schema })
			};
			if (Object.keys(root).length) out[ROOT_KEY] = root;
		}
		return out;
	};
	const entries = entriesOf(raw).flatMap((entry) => {
		const match = matchOf(entry);
		if (!match || !isPlainObject(entry)) return [];
		const to = files.filter((f) => matchesName(match, f.name));
		const own = kept(entry, to);
		if (!Object.keys(own).length) return [];
		const names = to.map((f) => f.goesAs ?? f.name);
		const { [ROOT_KEY]: root, ...fields } = own;
		return [
			{
				[ROOT_KEY]: {
					match: names.length === 1 ? names[0] : names,
					...(root as object | undefined)
				},
				...fields
			}
		];
	});
	const { [ROOT_KEY]: root, ...fields } = kept(raw, files);
	const settings = {
		...(root as object | undefined),
		...(entries.length && { files: entries })
	};
	const out = {
		...(Object.keys(settings).length && { [ROOT_KEY]: settings }),
		...fields
	};
	return Object.keys(out).length ? `${stringify(out, '\t')}\n` : undefined;
}
