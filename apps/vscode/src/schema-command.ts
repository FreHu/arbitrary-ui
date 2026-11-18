// "Make JSON Schema from the Data": writes `<name>.schema.json` beside a data file, the schema the
// command line's `infer-schema` writes, and opens it. The preview reads it as the data's schema at
// once and flags the values it leaves out; the message names the first of them.
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { schemaFile } from '@arbitrary-ui/core/infer/schema-file';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readFile } from '@arbitrary-ui/core/input/decode';
import { dataStem, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { fileTypeOf } from '@arbitrary-ui/core/plugins';
import * as vscode from 'vscode';

/** Values that break the new schema, named in the message. */
const NAMED = 3;

const nameOf = (uri: vscode.Uri) => uri.path.split('/').pop()!;

async function exists(uri: vscode.Uri) {
	try {
		await vscode.workspace.fs.stat(uri);
		return true;
	} catch {
		return false;
	}
}

/** The data file as the app reads it: a plugin's file type from its bytes, with its companion. */
async function readData(uri: vscode.Uri): Promise<string> {
	const name = nameOf(uri);
	const companion = fileTypeOf(name)?.companion;
	const beside =
		companion
		&& vscode.Uri.joinPath(uri, '..', dataStem(name) + companion.extension);
	const companionText =
		beside && (await exists(beside))
			? new TextDecoder().decode(await vscode.workspace.fs.readFile(beside))
			: undefined;
	const bytes = await vscode.workspace.fs.readFile(uri);
	const file = new File([bytes as Uint8Array<ArrayBuffer>], name);
	return (await readFile(file, companionText, vscode.env.language)).decoded
		.text;
}

/** Writes the schema of the saved data file at `uri` beside it, asking before replacing one. */
export async function writeDataSchema(uri: vscode.Uri) {
	const name = nameOf(uri);
	const target = vscode.Uri.joinPath(uri, '..', sidecarNames(name).schema);
	const targetName = nameOf(target);
	if (await exists(target)) {
		const replace = vscode.l10n.t('Replace');
		const answer = await vscode.window.showWarningMessage(
			vscode.l10n.t(
				'Arbitrary UI: {name} is already beside the data. Write a schema made from the data over it?',
				{ name: targetName }
			),
			{ modal: true },
			replace
		);
		if (answer !== replace) return;
	}
	// What the schema expects at a value is told in the reader's language.
	useLanguage(vscode.env.language);
	const { value } = parseResponse(await readData(uri), name);
	const made = schemaFile(value);
	await vscode.workspace.fs.writeFile(
		target,
		new TextEncoder().encode(made.text)
	);
	await vscode.window.showTextDocument(target, { preview: false });
	if (made.unchecked !== undefined)
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: wrote {name}, but couldn't check the data against it: {reason}",
				{ name: targetName, reason: made.unchecked }
			)
		);
	else if (made.breaks.length) {
		const named = made.breaks
			.slice(0, NAMED)
			.map((b) => `${b.path}: ${b.text}`);
		if (made.breaks.length + made.more > NAMED) named.push('…');
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				'Arbitrary UI: wrote {name}. Values that look like mistakes are left outside it, and the preview flags them: {values}',
				{ name: targetName, values: named.join('; ') }
			)
		);
	}
}
