// Answers what the host asks of a file by its address: its name, its text, whether it is there.
import * as vscode from 'vscode';
import { decodeBytes, textIn } from '@arbitrary-ui/core/input/text-in';
import { plainLineEnds } from '@arbitrary-ui/core/infer/text-shift';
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

/** Reads the text of the file on disk, in the encoding it is in. Throws where it can't be read. */
export const fileText = async (uri: vscode.Uri): Promise<string> =>
	textIn(await vscode.workspace.fs.readFile(uri));

/** Reads the bytes of the file on disk; undefined where it can't be read. */
export const readOrNone = (uri: vscode.Uri): Promise<Uint8Array | undefined> =>
	Promise.resolve(vscode.workspace.fs.readFile(uri)).catch(() => undefined);

/**
 * Opens the file to be changed and saved, in the encoding the preview reads it in (fileText). VS Code opens
 * one with no byte-order mark in the encoding of its settings: saved so, letters it misread would be lost.
 */
export async function openAsRead(
	uri: vscode.Uri
): Promise<vscode.TextDocument> {
	const doc = await vscode.workspace.openTextDocument(uri);
	if (doc.isDirty) return doc;
	const { text, encoding } = decodeBytes(
		await vscode.workspace.fs.readFile(uri)
	);
	if (plainLineEnds(doc.getText()) === plainLineEnds(text)) return doc;
	// VS Code's names are the browser's, without their hyphens.
	return vscode.workspace.openTextDocument(uri, {
		encoding: encoding.replace(/[^a-z0-9]/g, '')
	});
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

/** Changes `doc` into `text`, only where the two differ: nothing the reader didn't change is written again. */
export async function writeDifference(
	doc: vscode.TextDocument,
	text: string
): Promise<boolean> {
	const was = doc.getText();
	if (was === text) return true;
	const max = Math.min(was.length, text.length);
	let start = 0;
	while (start < max && was[start] === text[start]) start++;
	let end = 0;
	while (end < max - start && was.at(-1 - end) === text.at(-1 - end)) end++;
	// Not between the halves of an emoji or of a line end.
	const cuts = (i: number) =>
		/^(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|\r\n)$/.test(was.slice(i - 1, i + 1));
	if (cuts(start)) start--;
	if (cuts(was.length - end)) end--;
	const edit = new vscode.WorkspaceEdit();
	edit.replace(
		doc.uri,
		new vscode.Range(doc.positionAt(start), doc.positionAt(was.length - end)),
		text.slice(start, text.length - end)
	);
	return vscode.workspace.applyEdit(edit);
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
