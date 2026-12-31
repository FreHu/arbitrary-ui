// Holds a column or block renamed in a data file back from its aui file until the data is saved: the two then follow
// in one step, and neither does where the change is dropped. VS Code saves, undoes and reverts a file by itself, in any
// of its editors, so the file's text says which renames it has (core's RenamesMade).
import * as vscode from 'vscode';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import {
	followed,
	RenamesMade,
	type ToFollow,
	type RenamedLine
} from '@arbitrary-ui/core/infer/waiting-renames';
import { renameInAui } from './aui-file';

/** Holds a data file some column or block of was renamed in, while it is open. */
interface Renamings {
	aui: vscode.Uri;
	made: RenamesMade;
	/** Ends once the aui file has what the last save gave it. */
	settled: Promise<void>;
}

/** Holds how long a file closed may take to open again: Change Language Mode closes it and opens it. */
const REOPENS_MS = 1000;

/** Holds the files by their addresses. */
const files = new Map<string, Renamings>();

const documentOf = (uri: vscode.Uri) =>
	vscode.workspace.textDocuments.find(
		(d) => d.uri.toString() === uri.toString()
	);

/** Has the aui file follow what the saved text of `doc` has renamed, after what is written into it already. */
function settle(doc: vscode.TextDocument): Promise<void> {
	const file = files.get(doc.uri.toString());
	if (!file) return Promise.resolve();
	return (file.settled = file.settled
		.then(async () => {
			const text = doc.getText();
			const waiting = file.made.waiting(text);
			// Also where it can't be written: that is said, and the reader's to mend.
			file.made.saved(text);
			if (waiting.renames.length) await renameInAui(file.aui, waiting);
		})
		.catch((e: unknown) => console.error(e)));
}

/** Follows data files as they are saved and closed. */
export const followSaves = (): vscode.Disposable =>
	vscode.Disposable.from(
		vscode.workspace.onDidSaveTextDocument(
			(d) => void settle(d).catch(console.error)
		),
		vscode.workspace.onDidCloseTextDocument(({ uri }) => {
			setTimeout(() => {
				if (!documentOf(uri)) files.delete(uri.toString());
			}, REOPENS_MS);
		})
	);

/**
 * Follows a rename the page made in the data file at `uri`: at once where the file is saved, else with its next save.
 */
export async function dataRenamed(
	uri: vscode.Uri,
	aui: vscode.Uri,
	r: Renamed,
	line: RenamedLine
): Promise<void> {
	const doc = documentOf(uri);
	// Too large for a text document: written already, and undone by the page alone.
	if (!doc) return renameInAui(aui, { renames: [r] });
	const key = uri.toString();
	const file = files.get(key) ?? {
		aui,
		made: new RenamesMade(),
		settled: Promise.resolve()
	};
	files.set(key, file);
	file.made.add(r, line, doc.getText());
	if (!doc.isDirty) await settle(doc);
}

/** Ends once the aui file of `uri` has what the last save gave it. */
export const settled = (uri: vscode.Uri): Promise<void> =>
	files.get(uri.toString())?.settled ?? Promise.resolve();

/** Gives what the aui file of `uri` has to follow to go by the file's unsaved text; nothing once it is saved. */
export function waitingOf(uri: vscode.Uri): ToFollow {
	const doc = documentOf(uri);
	const file = doc?.isDirty && files.get(uri.toString());
	return file ? file.made.waiting(doc.getText()) : { renames: [] };
}

/** Gives the text of the aui file as the unsaved text of the file at `uri` goes by it. */
export const auiShown = (
	uri: vscode.Uri,
	auiText: string | undefined
): string | undefined => followed(auiText, waitingOf(uri)).text;
