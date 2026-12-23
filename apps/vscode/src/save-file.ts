// Saves what the preview hands over (a chart's image, a table's CSV, an exported page) where the reader
// says in VS Code's own save dialog, then offers to open it.
import type { Saved } from '@arbitrary-ui/viewer/render/download';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { baseName, extensionOf } from '@arbitrary-ui/core/input/file-name';
import { homedir } from 'node:os';
import * as vscode from 'vscode';
import { fileName } from './files';

/**
 * Asks where to save `bytes`, starting from `name` in the folder `beside`, else in the workspace's first one,
 * else in the reader's own, and writes them there. Says why where that fails; a dialog closed says nothing.
 */
export async function saveFile(
	name: string,
	bytes: Uint8Array,
	beside: vscode.Uri | undefined
): Promise<{ saved: Saved; uri?: vscode.Uri }> {
	const folder =
		beside
		?? vscode.workspace.workspaceFolders?.[0].uri
		?? vscode.Uri.file(homedir());
	const extension = extensionOf(name);
	const uri = await vscode.window.showSaveDialog({
		defaultUri: vscode.Uri.joinPath(folder, baseName(name)),
		...(extension && { filters: { [extension.toUpperCase()]: [extension] } })
	});
	if (!uri) return { saved: 'cancelled' };
	try {
		await vscode.workspace.fs.writeFile(uri, bytes);
	} catch (e) {
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: couldn't write {name} ({reason}). Check that you can write to its folder.",
				{ name: fileName(uri), reason: messageOf(e) }
			)
		);
		return { saved: 'failed' };
	}
	return { saved: 'saved', uri };
}

/** Says a file is saved, and opens it or shows it in its folder where the reader picks that. */
export async function offerSaved(uri: vscode.Uri) {
	// Neither the system's browser nor its file manager reaches a file on another machine.
	const local = uri.scheme === 'file' && !vscode.env.remoteName;
	const inWorkspace = !!vscode.workspace.getWorkspaceFolder(uri);
	const open = vscode.l10n.t('Open in Browser');
	const reveal = vscode.l10n.t('Reveal');
	const picked = await vscode.window.showInformationMessage(
		vscode.l10n.t('Arbitrary UI: saved {name}.', { name: fileName(uri) }),
		...(local && extensionOf(uri.path) === 'html' ? [open] : []),
		...(local || inWorkspace ? [reveal] : [])
	);
	if (picked === open) await vscode.env.openExternal(uri);
	else if (picked === reveal)
		await vscode.commands.executeCommand(
			local ? 'revealFileInOS' : 'revealInExplorer',
			uri
		);
}
