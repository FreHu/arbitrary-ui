// Runs "Make JSON Schema from the Data": writes `<name>.schema.json` beside a data file, the schema the
// command line's `infer-schema` writes, and opens it. The preview reads it as the data's schema at
// once and flags the values it leaves out; the message names the first of them.
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import {
	breakLines,
	schemaFile
} from '@arbitrary-ui/core/infer/schema/schema-file';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readWithCompanion } from '@arbitrary-ui/core/input/decode';
import { optionsBeside } from '@arbitrary-ui/core/input/masked-file';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { unreadDocument } from '@arbitrary-ui/core/input/unread-document';
import { Refusal } from '@arbitrary-ui/core/input/unreadable';
import * as vscode from 'vscode';
import { exists, fileName, unsavedText } from './files';

/** Sets how many values that break the new schema are named in the message. */
const NAMED = 3;

/** Reads the data file's text as the preview shows it: an editor's unsaved one, else the file's (readWithCompanion). */
async function readData(uri: vscode.Uri): Promise<string> {
	const unsaved = unsavedText(uri);
	if (unsaved !== undefined) return unsaved;
	const bytes = await vscode.workspace.fs.readFile(uri);
	const file = new File([bytes as Uint8Array<ArrayBuffer>], fileName(uri), {
		lastModified: (await vscode.workspace.fs.stat(uri)).mtime
	});
	const beside = async (name: string) => {
		const at = vscode.Uri.joinPath(uri, '..', name);
		return (await exists(at))
			? new TextDecoder().decode(await vscode.workspace.fs.readFile(at))
			: undefined;
	};
	// A schema made from part of a file would miss what the rest holds.
	const read = await readWithCompanion(file, beside, vscode.env.language, {
		whole: true
	});
	// A schema of the document that says the file couldn't be read would describe nothing.
	if (read.error !== undefined) throw new Error(read.error);
	return read.decoded.text;
}

/** Writes the schema of the data file at `uri` beside it, asking before replacing one. */
export async function writeDataSchema(uri: vscode.Uri) {
	const name = fileName(uri);
	const target = vscode.Uri.joinPath(uri, '..', sidecarNames(name).schema);
	const targetName = fileName(target);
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
	await loadLanguage(vscode.env.language);
	useLanguage(vscode.env.language);
	let made: ReturnType<typeof schemaFile>;
	// A data file deleted since the click, or one that doesn't read as its format.
	try {
		const text = await readData(uri);
		let value: unknown;
		try {
			({ value } = parseResponse(text, name));
		} catch (e) {
			throw new Refusal(unreadDocument(name, messageOf(e), text), { cause: e });
		}
		const { auiOptions, unknown } = await optionsBeside(
			name,
			(beside) =>
				vscode.workspace.fs
					.readFile(vscode.Uri.joinPath(uri, '..', beside))
					.then(undefined, () => undefined) as Promise<Uint8Array | undefined>
		);
		if (unknown)
			throw new Error(
				vscode.l10n.t(
					"The aui file beside it isn't JSON, so its masks aren't known."
				)
			);
		made = schemaFile(value, { auiOptions });
	} catch (e) {
		vscode.window.showWarningMessage(
			e instanceof Refusal
				? `Arbitrary UI: ${e.message}`
				: vscode.l10n.t(
						"Arbitrary UI: couldn't make a schema from {name}: {reason}",
						{ name, reason: messageOf(e) }
					)
		);
		return;
	}
	try {
		await vscode.workspace.fs.writeFile(
			target,
			new TextEncoder().encode(made.text)
		);
	} catch (e) {
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: couldn't write {name} ({reason}). Check that you can write to its folder.",
				{ name: targetName, reason: messageOf(e) }
			)
		);
		return;
	}
	await vscode.window.showTextDocument(target, { preview: false });
	// The schema was just made from this data: its own checker rejecting it is a product bug.
	if (made.unchecked !== undefined)
		vscode.window.showWarningMessage(
			`Arbitrary UI: wrote ${targetName}, but the schema checker rejected the schema made from the data: ${made.unchecked}`
		);
	else if (made.breaks.length) {
		const { lines: named, more } = breakLines(made, NAMED);
		if (more) named.push('…');
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				'Arbitrary UI: wrote {name}. Values that look like mistakes are left outside it, and the preview flags them: {values}',
				{ name: targetName, values: named.join('; ') }
			)
		);
	}
}
