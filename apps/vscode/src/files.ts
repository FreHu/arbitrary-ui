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
