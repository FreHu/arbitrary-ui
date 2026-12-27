// Runs "Make JSON Schema from the Data": writes `<name>.schema.json` beside a data file, the schema the
// command line's `infer-schema` writes, and opens it. The preview reads it as the data's schema at
// once and flags the values it leaves out; the message names the first of them.
import { loadLanguage } from '@arbitrary-ui/core/i18n/index';
import { useLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { messageOf, reasonOf } from '@arbitrary-ui/core/infer/guards';
import {
	breakLines,
	schemaFile
} from '@arbitrary-ui/core/infer/schema/schema-file';
import type { SchemaSource } from '@arbitrary-ui/core/infer/schema/schema-from-data';
import { cellReading } from '@arbitrary-ui/core/infer/aui';
import { masksUnknown } from '@arbitrary-ui/core/input/shared-schema';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { readWithCompanion } from '@arbitrary-ui/core/input/decode';
import { optionsBeside } from '@arbitrary-ui/core/input/masked-file';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { unreadDocument } from '@arbitrary-ui/core/input/unread-document';
import { Refusal } from '@arbitrary-ui/core/input/unreadable';
import * as vscode from 'vscode';
import { exists, fileName, unsavedText } from './files';

/** Sets how many values that break the new schema are named in the message. */
export const NAMED = 3;

/**
 * Reads the data file's text as the preview shows it: an editor's unsaved one, else the file's (readWithCompanion).
 * `readBy`: the name that says its format, where the text is the file's own.
 */
async function readData(
	uri: vscode.Uri
): Promise<{ text: string; readBy?: string }> {
	const unsaved = unsavedText(uri);
	if (unsaved !== undefined) return { text: unsaved, readBy: fileName(uri) };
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
	const { text } = read.decoded;
	// A file read from its bytes is its document as JSON, whatever its name says.
	return read.value ? { text } : { text, readBy: fileName(uri) };
}

/** Has core's words, what a schema expects at a value among them, in the reader's language. */
export async function speak() {
	await loadLanguage(vscode.env.language);
	useLanguage(vscode.env.language);
}

/** Holds a data file as read for its schema. */
export interface SchemaInput extends SchemaSource {
	uri: vscode.Uri;
	/** Names the file in messages. */
	name: string;
	text: string;
}

/**
 * Reads the data file at `uri` as the preview shows it, with the options that say what is masked in it; undefined
 * where it can't be read (deleted since the click, not what its format is) or its masks aren't known, which is said.
 */
export async function readForSchema(
	uri: vscode.Uri,
	name = fileName(uri)
): Promise<SchemaInput | undefined> {
	try {
		const { text, readBy } = await readData(uri);
		const { auiOptions, unknown } = await optionsBeside(
			fileName(uri),
			(beside) =>
				vscode.workspace.fs
					.readFile(vscode.Uri.joinPath(uri, '..', beside))
					.then(undefined, () => undefined) as Promise<Uint8Array | undefined>
		);
		if (unknown) throw new Refusal(masksUnknown(name));
		try {
			// The options say how a CSV's cells read: whether its first line is the header, what holds a list.
			const { value } = parseResponse(text, readBy, cellReading(auiOptions));
			return { uri, name, text, value, auiOptions };
		} catch (e) {
			throw new Refusal(unreadDocument(name, messageOf(e), text), { cause: e });
		}
	} catch (e) {
		vscode.window.showWarningMessage(
			e instanceof Refusal
				? `Arbitrary UI: ${e.message}`
				: vscode.l10n.t(
						"Arbitrary UI: couldn't make a schema from {name}: {reason}",
						{ name, reason: reasonOf(e) }
					)
		);
		return undefined;
	}
}

/** Writes `text` at `target`, saying why where that fails; tells whether it did. */
export async function writeOrSay(
	target: vscode.Uri,
	text: string
): Promise<boolean> {
	try {
		await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(text));
		return true;
	} catch (e) {
		vscode.window.showWarningMessage(
			vscode.l10n.t(
				"Arbitrary UI: couldn't write {name} ({reason}). Check that you can write to its folder.",
				{ name: fileName(target), reason: reasonOf(e) }
			)
		);
		return false;
	}
}

/** Writes a schema's text at `target` and opens it; tells whether it was written. */
export async function saveSchema(target: vscode.Uri, text: string) {
	if (!(await writeOrSay(target, text))) return false;
	await vscode.window.showTextDocument(target, { preview: false });
	return true;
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
				'Arbitrary UI: {name} is already beside the data. Replace it with a schema made from the data?',
				{ name: targetName }
			),
			{ modal: true },
			replace
		);
		if (answer !== replace) return;
	}
	await speak();
	const data = await readForSchema(uri);
	if (!data) return;
	const made = schemaFile(data.value, data);
	if (!(await saveSchema(target, made.text))) return;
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
