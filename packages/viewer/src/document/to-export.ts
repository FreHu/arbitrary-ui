// Gives what Viewer.svelte shows of a document as an export takes it (export/export-document.ts), for the
// hosts whose toolbar has Export.
import type { AuiOptions } from '@arbitrary-ui/core/infer/aui';
import { toldBy } from '@arbitrary-ui/core/input/file-warnings';
import { withAuiEdits, type AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { fileStem } from '@arbitrary-ui/core/input/file-name';
import { FOLDER_AUI, sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import {
	schemaLeftOut,
	type SchemaLeftOut
} from '@arbitrary-ui/core/input/schema-note';
import type { DocumentToExport } from '../export/export-document';
import { pageTitle } from '../export/page';
import { fileNameOf } from '../render/download';
import type { ViewerDoc } from '../types';
import type { DocumentRead } from './read';

/** Tells what isn't applied of the schema `doc`'s text goes by, for a host that says where it read one. */
export const schemaLeftOf = (doc: ViewerDoc): SchemaLeftOut | undefined =>
	doc.schemaFrom
	&& schemaLeftOut(
		{
			name: doc.name,
			text: doc.text,
			auiText: doc.files?.auiText,
			folderAuiText: doc.files?.folderAui?.[0]?.text
		},
		{ ...doc, schemaPath: doc.schemaFrom.path },
		doc.schemaFrom
	);

/**
 * Builds the document to export from what shows: the last text that read, under the options with what the
 * reader changed in the view and hasn't saved, so a mask picked there masks the export too. Undefined where
 * nothing shows and nothing says why, or where the host doesn't say what lies beside the data
 * (ViewerDoc.files): its masks aren't known then.
 */
export function documentToExport({
	doc,
	read,
	settings,
	edits,
	maskNotes
}: {
	doc: ViewerDoc;
	read: DocumentRead;
	/** Holds the options as the preview shows them, the text's own comments laid in. */
	settings: Pick<ViewerDoc, 'auiOptions' | 'schemaOptions' | 'schema'>;
	edits: readonly AuiEdit[];
	/** Says which masks hide nothing, a sentence each. */
	maskNotes: readonly string[];
}): DocumentToExport | undefined {
	const { files, original } = doc;
	// One that never read goes on, for the export to say why it won't.
	const error = read.error ?? doc.readError;
	if (!files || (!read.hasValue && error === undefined)) return undefined;
	const withEdits = (options: AuiOptions) =>
		edits.length ? withAuiEdits(options, edits) : options;
	const auiOptions = withEdits(settings.auiOptions);
	const shownName = files.title ?? (doc.name ? fileStem(doc.name) : 'export');
	const { value } = read;
	// Text that doesn't read is what the export names the line of.
	const readFrom = read.error === undefined ? read.readFrom : undefined;
	return {
		work: {
			name: fileNameOf(doc.name ?? `${shownName}.${read.format}`),
			// A file read from its bytes has no text: its JSON is written when an export asks.
			get text() {
				return read.fromBytes
					? `${stringify(value, '\t')}\n`
					: (readFrom ?? doc.text);
			},
			value,
			auiOptions,
			auiText: files.auiText,
			css: doc.css,
			schema: doc.schema ?? '',
			schemaFiles: doc.schemaFiles ?? {},
			folderAui: files.folderAui
		},
		auiName:
			files.auiName ?? (doc.name ? sidecarNames(doc.name).aui : FOLDER_AUI),
		original,
		textFile: doc.textFile,
		maskNotes,
		title: pageTitle(auiOptions, shownName),
		printedName: doc.name ?? shownName,
		// Each named: the page's text holds whatever is here, and the document holds the data unmasked.
		settings: {
			auiOptions,
			ownKeys: doc.ownKeys,
			ownOptions: doc.ownOptions && withEdits(doc.ownOptions),
			rulesFrom: doc.rulesFrom,
			schemaOptions: settings.schemaOptions,
			schema: settings.schema || undefined,
			schemaFiles: doc.schemaFiles,
			format: doc.format,
			paging: doc.paging,
			theme: doc.theme,
			css: doc.css,
			hostCss: doc.hostCss,
			language: doc.language,
			// The page shows in its reader's light or dark, and fonts.
			fonts: 'system'
		},
		format: read.format,
		error,
		read: {
			decoded: doc.textFile?.decoded,
			misnamed: doc.misnamed,
			leftOut: doc.leftOut,
			...toldBy(read, auiOptions),
			headerStated: auiOptions.$?.header !== undefined,
			schema: schemaLeftOf(doc)
		},
		part: doc.part,
		readWhole: doc.readWhole,
		underOptions: settings.schemaOptions,
		comparison: files.comparison
	};
}
