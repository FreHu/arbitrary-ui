// Answers what the host asks of a file by its address: its name, whether it is there.
import * as vscode from 'vscode';
import { baseName } from '@arbitrary-ui/core/input/file-name';

/** Gives the file's name, its address's last part. */
export const fileName = (uri: vscode.Uri) => baseName(uri.path);

/** Tells whether something is at `uri`. */
export const exists = (uri: vscode.Uri): Promise<boolean> =>
	Promise.resolve(vscode.workspace.fs.stat(uri)).then(
		() => true,
		() => false
	);
