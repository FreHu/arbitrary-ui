// Answers what the host asks of a file by its address: its name, whether it is there.
import * as vscode from 'vscode';
import { baseName } from '@arbitrary-ui/core/input/file-name';

/** Gives the file's name, its address's last part. */
export const fileName = (uri: vscode.Uri) => baseName(uri.path);

/** Gives the text an editor holds of the file with unsaved changes; undefined where it has none. */
export function unsavedText(uri: vscode.Uri): string | undefined {
	const open = vscode.workspace.textDocuments.find(
		(d) => d.uri.toString() === uri.toString()
	);
	return open?.isDirty ? open.getText() : undefined;
}

/** Tells whether something is at `uri`. */
export const exists = (uri: vscode.Uri): Promise<boolean> =>
	Promise.resolve(vscode.workspace.fs.stat(uri)).then(
		() => true,
		() => false
	);

/** Tells whether two addresses are the same file's. */
export const same = (a: vscode.Uri, b: vscode.Uri) =>
	a.toString() === b.toString();

/** Writes the start of `doc` over with what it holds: unsaved from then on, with the same text. */
export async function rewriteStart(doc: vscode.TextDocument): Promise<void> {
	const { uri } = doc;
	const first = new vscode.Range(doc.positionAt(0), doc.positionAt(1));
	const text = doc.getText(first);
	const write = async (range: vscode.Range, to: string) => {
		const edit = new vscode.WorkspaceEdit();
		edit.replace(uri, range, to);
		await vscode.workspace.applyEdit(edit);
	};
	if (text) {
		await write(first, text);
		return;
	}
	await write(first, ' ');
	await write(new vscode.Range(0, 0, 0, 1), '');
}

/** Replaces the whole text of `doc` with `text`, as one undoable edit; says whether VS Code took it. */
export function replaceText(
	doc: vscode.TextDocument,
	text: string
): Thenable<boolean> {
	const edit = new vscode.WorkspaceEdit();
	edit.replace(
		doc.uri,
		new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)),
		text
	);
	return vscode.workspace.applyEdit(edit);
}
