// What the host asks of a file by its address: its name, whether it is there.
import * as vscode from 'vscode';

/** The file's name, its address's last part. */
export const fileName = (uri: vscode.Uri) => uri.path.split('/').pop()!;

/** Whether something is at `uri`. */
export const exists = (uri: vscode.Uri): Promise<boolean> =>
	Promise.resolve(vscode.workspace.fs.stat(uri)).then(
		() => true,
		() => false
	);
