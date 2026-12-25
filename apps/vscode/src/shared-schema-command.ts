// Runs "Make JSON Schema from the Data" on several files picked in the Explorer: one schema that fits them all, as
// the command line's `infer-schema` makes it, saved where the reader says. Then offers to name it in their folder's
// `aui.json`, so these files and the next ones are checked against it: written only once the reader agrees.
import { schemaOfFiles } from '@arbitrary-ui/core/infer/schema/schema-file';
import type { AuiUneditable } from '@arbitrary-ui/core/infer/aui-edit';
import {
	schemasNamed,
	SCHEMA_WITHIN
} from '@arbitrary-ui/core/input/named-schema';
import { readBeside } from '@arbitrary-ui/core/input/read-beside';
import {
	entryOffers,
	goesWithData,
	kindsDiffer,
	notDescribed,
	sharedSchemaName,
	type EntryOffer
} from '@arbitrary-ui/core/input/shared-schema';
import {
	FOLDER_AUI,
	isDataFile,
	isSchemaName
} from '@arbitrary-ui/core/input/sidecar';
import { spaced } from '@arbitrary-ui/core/infer/aui-edit';
import * as vscode from 'vscode';
import { exists, fileName, replaceText, same } from './files';
import {
	NAMED,
	readForSchema,
	saveSchema,
	speak,
	writeDataSchema,
	writeOrSay,
	type SchemaInput
} from './schema-command';

/** Sets how many files a message names; the rest are counted. */
const FILES_NAMED = 8;

const warn = (message: string) => {
	vscode.window.showWarningMessage(`Arbitrary UI: ${message}`);
};
const folderOf = (uri: vscode.Uri) => vscode.Uri.joinPath(uri, '..');

/** Lists names, the first few of many. */
const listed = (names: readonly string[]) =>
	names.length > FILES_NAMED
		? vscode.l10n.t('{files} and {n} more', {
				files: names.slice(0, FILES_NAMED).join(', '),
				n: names.length - FILES_NAMED
			})
		: names.join(', ');

/** Makes one schema for the files at `uris`. `onopened` runs once it shows in the editor. */
export async function writeSharedSchema(
	uris: readonly vscode.Uri[],
	onopened: () => void
) {
	await speak();
	const named = (uri: vscode.Uri) =>
		uris.filter((u) => fileName(u) === fileName(uri)).length > 1
			? vscode.workspace.asRelativePath(uri)
			: fileName(uri);
	const data = await dataAmong(uris);
	const left = uris.filter((u) => !data.includes(u));
	if (left.length)
		vscode.window.showInformationMessage(
			`Arbitrary UI: ${left.map((u) => notDescribed(named(u))).join(' ')}`
		);
	if (data.length === 1) {
		await writeDataSchema(data[0]);
		onopened();
	}
	if (data.length < 2) return;

	const files: SchemaInput[] = [];
	for (const uri of data) {
		const read = await readForSchema(uri, named(uri));
		if (!read) return;
		files.push(read);
	}
	const why = kindsDiffer(files);
	if (why !== undefined) return warn(why);
	const made = schemaOfFiles(files);

	const folder = folderOf(data[0]);
	const target = await vscode.window.showSaveDialog({
		defaultUri: vscode.Uri.joinPath(
			folder,
			sharedSchemaName(data.map(fileName), fileName(folder))
		),
		filters: { 'JSON Schema': ['json'] },
		title: vscode.l10n.t('Save the JSON Schema')
	});
	if (!target) return;
	if (data.some((u) => same(u, target)))
		return warn(
			vscode.l10n.t(
				'{name} is one of the data files. Save the schema under another name.',
				{
					name: fileName(target)
				}
			)
		);
	if (!(await saveSchema(target, made.text))) return;
	onopened();
	sayBreaks(files, made.breaks, fileName(target));
	await offerEntry(files, target);
}

/** Keeps the data among the files picked, as infer-schema does: no folder, aui file or schema, unless there is nothing else. */
async function dataAmong(uris: readonly vscode.Uri[]): Promise<vscode.Uri[]> {
	const isFile = await Promise.all(
		uris.map((u) =>
			vscode.workspace.fs.stat(u).then(
				({ type }) => !(type & vscode.FileType.Directory),
				() => true
			)
		)
	);
	const files = uris.filter((_, i) => isFile[i]);
	const data = files.filter((u) => {
		const name = fileName(u);
		return isDataFile(name) && !goesWithData(name);
	});
	return data.length ? data : files.filter((u) => goesWithData(fileName(u)));
}

/** Says which values the schema leaves out as likely mistakes, by file. */
function sayBreaks(
	files: readonly SchemaInput[],
	breaks: ReturnType<typeof schemaOfFiles>['breaks'],
	name: string
) {
	const unchecked = breaks.find((b) => b.unchecked !== undefined);
	if (unchecked)
		// The schema was just made from this data: its own checker rejecting it is a product bug.
		return warn(
			`wrote ${name}, but the schema checker rejected the schema made from the data: ${unchecked.unchecked}`
		);
	const lines = files.flatMap((f, i) =>
		breaks[i].breaks.map((b) => `${f.name}: ${b.path}: ${b.text}`)
	);
	if (!lines.length) return;
	const more =
		lines.length > NAMED || breaks.some((b) => b.more > 0) ? ['…'] : [];
	warn(
		vscode.l10n.t(
			'wrote {name}. Values that look like mistakes are left outside it: {values}',
			{ name, values: [...lines.slice(0, NAMED), ...more].join('; ') }
		)
	);
}

/** Gives the path of `uri` from `folder`; undefined where it is outside. */
function pathFrom(folder: vscode.Uri, uri: vscode.Uri): string | undefined {
	// As written out, a drive's letter is in one case.
	const from = `${folder.toString()}/`;
	const at = uri.toString();
	return at.startsWith(from)
		? decodeURIComponent(at.slice(from.length))
		: undefined;
}

/** Offers to name the schema saved at `target` for `files` in their folder's `aui.json`, or says why it can't be. */
async function offerEntry(files: readonly SchemaInput[], target: vscode.Uri) {
	const folder = folderOf(files[0].uri);
	const schema = pathFrom(folder, target);
	const noEntry = (why: string) => {
		vscode.window.showInformationMessage(
			`Arbitrary UI: ${vscode.l10n.t("The files aren't checked against {name} yet.", { name: fileName(target) })} ${why}`
		);
	};
	if (files.some((f) => !same(folderOf(f.uri), folder)))
		return noEntry(
			vscode.l10n.t(
				'They are in several folders, and an aui.json applies to its own folder alone. Put a copy of the schema in each, and name it in an aui.json there.'
			)
		);
	if (schema === undefined)
		return noEntry(
			vscode.l10n.t(
				"An aui.json can't name a schema outside its folder. Save the schema in the folder of the files."
			)
		);
	const names = files.map((f) => fileName(f.uri));
	const others = (await vscode.workspace.fs.readDirectory(folder))
		.filter(([, type]) => !(type & vscode.FileType.Directory))
		.map(([name]) => name)
		.filter((n) => isDataFile(n) && !isSchemaName(n) && !names.includes(n));
	const keep = await withOwnSchema(files, folder, schema);
	const aui = vscode.Uri.joinPath(folder, FOLDER_AUI);
	const textNow = async () =>
		(await exists(aui))
			? (await vscode.workspace.openTextDocument(aui)).getText()
			: undefined;

	// Asked again where the file changed while the question was open: what it said may no longer hold.
	for (;;) {
		const text = await textNow();
		const offers = entryOffers(names, others, schema, text);
		if ('refused' in offers) return sayUneditable(aui, offers.refused);
		if (!offers.length) return;
		const picked = await ask(offers, schema, keep);
		if (!picked) return;
		if ((await textNow()) !== text) continue;
		return writeEntry(aui, picked, text === undefined);
	}
}

/** Lists the files that go by a schema of their own, which wins over one their folder's `aui.json` names. */
async function withOwnSchema(
	files: readonly SchemaInput[],
	folder: vscode.Uri,
	schema: string
): Promise<string[]> {
	const read = (path: string) =>
		vscode.workspace.fs.readFile(vscode.Uri.joinPath(folder, path)).then(
			(bytes) => new TextDecoder().decode(bytes),
			() => undefined
		) as Promise<string | undefined>;
	const own = await Promise.all(
		files.map(async ({ uri, text }) => {
			const name = fileName(uri);
			const start = text.slice(0, SCHEMA_WITHIN);
			const beside = await readBeside({ read }, name, start, {
				folderAui: false
			});
			const { first } = schemasNamed({ ...beside, name, text: start });
			const at = beside.schemaPath ?? first.find((s) => s.url)?.url;
			return at !== undefined && at !== schema;
		})
	);
	return files.flatMap((f, i) => (own[i] ? [f.name] : []));
}

/** Says what an offer does to the entry that is there with its `match`; undefined where it adds one. */
function updateText({ entry, updates, replaces }: EntryOffer) {
	const { match, schema } = entry.$;
	const which = { match: [match].flat().join(', '), schema };
	if (replaces !== undefined)
		return vscode.l10n.t(
			'The entry for {match} names {old} now. {schema} replaces it.',
			{ ...which, old: replaces }
		);
	return updates
		? vscode.l10n.t('The entry for {match} gets {schema}.', which)
		: undefined;
}

/** Shows the entry, by its pattern first, and which files it is for; gives the one the reader picks. */
async function ask(
	[first, byName]: EntryOffer[],
	schema: string,
	keep: readonly string[]
): Promise<EntryOffer | undefined> {
	const files = (label: string, names: readonly string[]) =>
		names.length ? [`${label} ${listed(names)}`] : [];
	const byNameUpdates = byName && updateText(byName);
	const detail = [
		updateText(first)
			?? vscode.l10n.t('This entry goes into aui.json: {entry}', {
				entry: spaced(first.entry)
			}),
		...files(vscode.l10n.t('Selected files it matches:'), first.matches),
		...files(
			vscode.l10n.t("It also matches files you didn't select:"),
			first.also
		),
		...files(
			vscode.l10n.t('These keep the schema they name or have beside them:'),
			keep
		),
		...files(
			vscode.l10n.t('A later entry gives these another schema:'),
			first.overruled
		),
		...(byNameUpdates
			? [`${vscode.l10n.t('For the selected files only:')} ${byNameUpdates}`]
			: [])
	].join('\n\n');
	const { match } = first.entry.$;
	const add = byName
		? vscode.l10n.t('Add for {match}', { match: [match].flat().join(', ') })
		: vscode.l10n.t('Add to aui.json');
	const only = vscode.l10n.t('Add for the Selected Files Only');
	const answer = await vscode.window.showInformationMessage(
		vscode.l10n.t('Check files like these against {name} from now on?', {
			name: schema
		}),
		{ modal: true, detail },
		...(byName ? [add, only] : [add])
	);
	if (answer === undefined) return undefined;
	return answer === only ? byName : first;
}

/** Writes the entry the reader picked into `aui.json`: into its editor alone where that holds unsaved changes. */
async function writeEntry(
	aui: vscode.Uri,
	{ text, entry }: EntryOffer,
	isNew: boolean
) {
	const name = FOLDER_AUI;
	const { schema } = entry.$;
	const open = vscode.l10n.t('Open');
	const say = async (message: string) => {
		if (
			(await vscode.window.showInformationMessage(
				`Arbitrary UI: ${message}`,
				open
			)) === open
		)
			await vscode.window.showTextDocument(aui, { preview: false });
	};
	if (isNew) {
		if (!(await writeOrSay(aui, text))) return;
	} else {
		const doc = await vscode.workspace.openTextDocument(aui);
		const { isDirty } = doc;
		const written = await replaceText(doc, text);
		if (written && isDirty)
			return say(
				vscode.l10n.t(
					'the entry is in {name}, which has unsaved changes. Save it to have the files checked.',
					{ name }
				)
			);
		if (!written || !(await doc.save()))
			return warn(
				vscode.l10n.t("couldn't write the entry into {name}.", { name })
			);
	}
	await say(
		vscode.l10n.t('{name} names {schema} for {match}.', {
			name,
			schema,
			match: listed([entry.$.match].flat())
		})
	);
}

/** Says why `aui.json` takes no entry, and opens it where it stops reading. */
async function sayUneditable(aui: vscode.Uri, why: AuiUneditable) {
	const doc = await vscode.workspace.openTextDocument(aui);
	const at = doc.positionAt('parseErrorAt' in why ? why.parseErrorAt : 0);
	const name = FOLDER_AUI;
	const open = vscode.l10n.t('Open');
	const picked = await vscode.window.showWarningMessage(
		`Arbitrary UI: ${
			'parseErrorAt' in why
				? vscode.l10n.t(
						"couldn't add the schema to {name}: it stops reading as JSON on line {line}. Fix it, then run the command again.",
						{ name, line: at.line + 1 }
					)
				: vscode.l10n.t(
						"couldn't add the schema to {name}: it isn't a JSON object, or its files setting isn't a list. Fix it, then run the command again.",
						{ name }
					)
		}`,
		open
	);
	if (picked === open)
		await vscode.window.showTextDocument(doc, {
			selection: new vscode.Range(at, at)
		});
}
