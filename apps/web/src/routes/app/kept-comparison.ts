// Remembers the comparison of remembered files shown last, for the next visit to open again: which files, and how the
// reader looks at them. Nothing of what the files hold, but what a choice in the view names (a filter's value), and that
// goes with the first of the files forgotten.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { loadJson, remove, save } from '@arbitrary-ui/core/input/storage';
import { dataFilesAmong } from '@arbitrary-ui/core/input/sidecar';
import {
	isKeptChoices,
	type Choice,
	type KeptChoices
} from '@arbitrary-ui/viewer/document/view-choices.svelte.ts';
import { isCurrent, type Current } from '#web/workspace/workspace.svelte.ts';
import type { ShownDoc } from './shown-doc.svelte.ts';

const KEPT_COMPARISON = 'arbitrary-ui:compared';

export interface KeptComparison {
	files: Current[];
	/** Keeps the files in this order, not by their names (FilesRead.inOrder). */
	inOrder?: boolean;
	/** Says their rules file goes with them (ShownDoc.comparing). */
	byRules?: boolean;
	viewEdits?: KeptChoices | Choice[];
}

const isKept = (v: unknown): v is KeptComparison =>
	isPlainObject(v)
	&& Array.isArray(v.files)
	&& v.files.length > 1
	&& v.files.every(isCurrent)
	&& isKeptChoices(v.viewEdits ?? []);

/** Gives what is kept of the comparison `doc` shows; undefined where one of its sides is no file the browser remembers. */
export function comparisonToKeep(doc: ShownDoc): KeptComparison | undefined {
	const { comparison, filesRead, remembered, sides } = doc;
	if (!comparison || !filesRead || sides || remembered.length < 2)
		return undefined;
	if (dataFilesAmong(filesRead.read).length !== remembered.length)
		return undefined;
	return {
		files: remembered,
		inOrder: filesRead.inOrder,
		byRules: doc.comparing,
		viewEdits: doc.written.viewEdits.toJSON()
	};
}

export const loadKeptComparison = () => loadJson(KEPT_COMPARISON, isKept, null);

export const keepComparison = (kept: KeptComparison) =>
	save(KEPT_COMPARISON, stringify(kept));

export const forgetComparison = () => remove(KEPT_COMPARISON);
