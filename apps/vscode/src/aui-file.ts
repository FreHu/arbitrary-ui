// Changes an aui file and saves it: a saved view, a rename followed through it, a schema's entry.
// Lint keeps the host's edits of aui text here (eslint.config.js).
import * as vscode from 'vscode';
import {
	auiUneditable,
	editAui,
	type AuiEdit
} from '@arbitrary-ui/core/infer/aui-edit';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import {
	followed,
	type Waiting
} from '@arbitrary-ui/core/infer/waiting-renames';
import { exists, fileName, openAsRead, writeDifference } from './files';

/** Warns with `words`; with `at`, offers to open `doc` there. */
export async function warnAt(
	doc: vscode.TextDocument,
	words: string,
	at?: vscode.Position
): Promise<void> {
	const open = vscode.l10n.t('Open');
	const picked = await vscode.window.showWarningMessage(
		words,
		...(at ? [open] : [])
	);
	if (at && picked === open)
		await vscode.window.showTextDocument(doc, {
			selection: new vscode.Range(at, at)
		});
}

/**
 * Changes the text of the aui file at `uri` through `change`, and saves it. What it holds unsaved stays
 * in it and is saved along. The change is an editor edit, so Undo takes it back and an open editor
 * shows it. `change` gives undefined where it has nothing to change: the file is then left as it is,
 * unsaved or not. Text that isn't a JSON object is left too, and said in `refusal`'s words, given the
 * line it stops reading at (undefined where it reads but is no object; no words, nothing said). A
 * write VS Code refuses is said in `refused`'s. Resolves to true once saved.
 */
export async function changeAui(
	uri: vscode.Uri,
	change: (text: string) => string | undefined,
	refusal: (line: number | undefined) => string | undefined,
	refused: string = vscode.l10n.t(
		"Arbitrary UI: couldn't write the view into {name}.",
		{ name: fileName(uri) }
	)
): Promise<boolean> {
	const doc = await openAsRead(uri);
	const before = doc.getText();
	const why = auiUneditable(before);
	if (why) {
		const at =
			'parseErrorAt' in why ? doc.positionAt(why.parseErrorAt) : undefined;
		const words = refusal(at && at.line + 1);
		// Answered whenever the reader does: what waits for the file goes on.
		if (words !== undefined)
			warnAt(doc, words, at).then(undefined, (e: unknown) => console.error(e));
		return false;
	}
	const after = change(before);
	if (after === undefined) return false;
	// The file on disk already says it.
	if (after === before && !doc.isDirty) return true;
	// VS Code refuses to save over a file that changed on disk since it was read.
	if (
		(after === before || (await writeDifference(doc, after)))
		&& (await doc.save())
	)
		return true;
	vscode.window.showWarningMessage(refused);
	return false;
}

/**
 * Writes the view's edits into the aui file at `uri`, made where there is none. Resolves to true once saved. `waiting`
 * lists the renames the unsaved data has over an aui text: the edits go by the new names, and the options then stay
 * under both, as the data may still be dropped.
 */
export async function writeAui(
	uri: vscode.Uri,
	edits: AuiEdit[],
	waiting: (auiText: string) => readonly Waiting[] = () => []
): Promise<boolean> {
	if (!(await exists(uri)))
		await vscode.workspace.fs.writeFile(uri, new Uint8Array());
	const name = fileName(uri);
	return changeAui(
		uri,
		(text) => {
			const both = waiting(text).map((r) => ({ ...r, keepOld: true }));
			return editAui(followed(text, both).text, edits);
		},
		(line) =>
			line === undefined
				? vscode.l10n.t(
						"Arbitrary UI: couldn't save the view: {name} isn't a JSON object. Fix it, then save again.",
						{ name }
					)
				: vscode.l10n.t(
						"Arbitrary UI: couldn't save the view because {name} has invalid JSON on line {line}. Fix it, then save again.",
						{ name, line }
					)
	);
}

/**
 * Follows the columns and markdown blocks `renames` tells of, renamed in a data file, through its own aui file (core's
 * followed): the keys and options that name them, and the formulas that read a column. Nothing where there is no aui
 * file, or it names them nowhere.
 */
export async function renameInAui(
	aui: vscode.Uri,
	renames: readonly Waiting[]
): Promise<void> {
	if (!(await exists(aui))) return;
	const name = fileName(aui);
	const said = (words: (r: Renamed) => string) => renames.map(words).join(' ');
	await changeAui(
		aui,
		(text) => {
			const after = followed(text, renames).text;
			return after === text ? undefined : after;
		},
		(line) =>
			// One that is no object names nothing: nothing of it stops applying.
			line === undefined
				? undefined
				: said(({ kind, from, to }) =>
						kind === 'column'
							? vscode.l10n.t(
									'Arbitrary UI: the column is now “{to}”, but {name} has invalid JSON on line {line}, so its options for “{from}” no longer apply. Fix it, then rename “{from}” to “{to}” in it.',
									{ name, line, from, to }
								)
							: vscode.l10n.t(
									'Arbitrary UI: the block is now “{to}”, but {name} has invalid JSON on line {line}, so its options for “{from}” no longer apply. Fix it, then rename “{from}” to “{to}” in it.',
									{ name, line, from, to }
								)
					),
		said(({ kind, from, to }) =>
			kind === 'column'
				? vscode.l10n.t(
						"Arbitrary UI: the column is now “{to}”, but {name} couldn't be saved, so its options for “{from}” don't apply until it is.",
						{ name, from, to }
					)
				: vscode.l10n.t(
						"Arbitrary UI: the block is now “{to}”, but {name} couldn't be saved, so its options for “{from}” don't apply until it is.",
						{ name, from, to }
					)
		)
	);
}
