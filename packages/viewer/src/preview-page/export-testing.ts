// Exports a document as the preview page's toolbar does, for the specs of a host's own half: what it read of
// a file goes in, and what would be saved comes out.
import {
	ownSchema,
	schemaOptionsOf
} from '@arbitrary-ui/core/infer/schema/schema';
import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import { viewerDoc } from '../document/doc-testing';
import { DocumentReader } from '../document/read';
import { documentToExport } from '../document/to-export';
import {
	exportChoicesOf,
	exportDocument,
	type DocumentToExport,
	type FileExport
} from '../export/export-document';
import { textsOfFiles, textsOfPage } from '../export/masked-testing';
import { Ticks, type FileAsker } from '../export/linked-choice.svelte.ts';
import { useSaver } from '../render/download';
import type { ShownDoc } from './doc-shown';
import type { ToolbarExports } from './toolbar';

/** Answers which linked files go along: those ticked as the dialog opens. */
export const TAKES_ALL: Pick<FileAsker, 'ask' | 'ticksOf'> = {
	ask: () => Promise.resolve(true),
	ticksOf: () => new Ticks()
};

/** Holds a file an export saved, with what the toolbar says after it. */
export interface SavedExport {
	as: FileExport;
	name: string;
	data: Blob;
	/** Lists every text in it, unpacked: a page's scripts, a zip's files. */
	texts: string[];
	notes: string[];
}

/** Reads `doc` as Viewer.svelte does and gives what its Export button takes. */
export function shownToExport(
	doc: ShownDoc,
	exports: ToolbarExports,
	edits: readonly AuiEdit[] = []
): DocumentToExport {
	const whole = viewerDoc(doc.text, doc);
	const { text, name, value } = whole;
	const read = new DocumentReader().read({
		text,
		name,
		fromBytes: value === undefined ? undefined : { text, value }
	});
	const schema = ownSchema(whole.schema, read.schema);
	const d = documentToExport({
		doc: whole,
		read,
		// A format's own schema (a token's) names its fields, as Viewer.svelte has it.
		settings: {
			...whole,
			schema,
			schemaOptions:
				schema === whole.schema
					? whole.schemaOptions
					: { ...whole.schemaOptions, ...schemaOptionsOf(schema) }
		},
		edits,
		maskNotes: []
	});
	if (!d) throw new Error('Nothing shows, so nothing can be exported');
	return { ...d, folder: exports.folder };
}

/** Exports a document in every way its menu has on. */
export async function everyExport(
	d: DocumentToExport,
	exports: ToolbarExports
): Promise<SavedExport[]> {
	const { can } = exportChoicesOf(d);
	const out: SavedExport[] = [];
	for (const as of ['page', 'files', 'fields'] as const) {
		if (as !== 'page' && !can[as]) continue;
		const files: { name: string; data: Blob }[] = [];
		const unsave = useSaver((name, data) => {
			files.push({ name, data });
			return Promise.resolve('saved');
		});
		const { notes } = await exportDocument(as, d, exports, TAKES_ALL).finally(
			unsave
		);
		for (const { name, data } of files)
			out.push({
				as,
				name,
				data,
				texts:
					as === 'page'
						? await textsOfPage(await data.text())
						: await textsOfFiles([
								{ name, data: new Uint8Array(await data.arrayBuffer()) }
							]),
				notes
			});
	}
	return out;
}
