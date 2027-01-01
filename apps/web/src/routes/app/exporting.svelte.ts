import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { ask } from './ask.svelte';
import type { DocumentPart } from '@arbitrary-ui/core/plugins';
import {
	schemaFile,
	type SchemaBreaks
} from '@arbitrary-ui/core/infer/schema/schema-file';
import type { Combined } from '@arbitrary-ui/core/input/combine';
import type { TogetherFile } from '@arbitrary-ui/core/input/open-together';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import type { WorkDoc } from '@arbitrary-ui/core/input/work-files';
import { downloadFile } from '@arbitrary-ui/viewer/render/download';
import { keepingFocus } from '@arbitrary-ui/viewer/render/active-element';
import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
import { printPage } from '@arbitrary-ui/viewer/render/printing.svelte.ts';
import { FileAsker } from '@arbitrary-ui/viewer/export/linked-choice.svelte.ts';
import type { ExportAs } from '@arbitrary-ui/viewer/export/export-as';
import {
	exportChoicesOf,
	exportDocument,
	maskNotesOf,
	partQuestion,
	refusesExport,
	sayNotes,
	type ComparedFiles,
	type DocumentToExport,
	type FileExport
} from '@arbitrary-ui/viewer/export/export-document';
import type {
	BesideSaved,
	Workspace
} from '#web/workspace/workspace.svelte.ts';
import { runtime } from '../../export/runtime.ts';

/** Holds several files open as one comparison: what Export > the files zips while it's unchanged. */
export interface Compared extends ComparedFiles {
	/** Says which of `inputs` is where in `text` (Combined.sources): an Alt+click opens the file a value came from. */
	sources?: Combined['sources'];
	/** Lists the files combined, in the order `sources` counts them. */
	inputs?: TogetherFile[];
}

/** Holds the made schema, where it went, and which data file it describes. */
export type SchemaMade = SchemaBreaks & {
	name: string;
	/** Says where it went: written beside the data, saved to the downloads, or only into the Schema tab. */
	went: 'beside' | 'downloads' | 'tab';
	of: string;
};

/** Exports what the page shows: as a page, a PDF, the files zipped, a copy with added fields, a schema. */
export class Exporting {
	#ws: Workspace;
	#doc: () => DocumentToExport;
	#schemaSaved: (text: string) => void;

	/** Asks which linked files go along (ExportFilesDialog). */
	readonly asker = new FileAsker();
	/** An export is running: the menu waits for it. */
	busy = $state(false);
	/** Holds the schema made last, for the bar that says where it went and what it leaves out. */
	schemaMade = $state.raw<SchemaMade>();

	/** Says which ways this document has, and what to say under a choice. */
	choices = $derived.by(() => exportChoicesOf(this.#doc()));
	/** A schema describes one document's data: not a comparison's or a markdown text's. */
	canSchema = $derived.by(() => {
		const d = this.#doc();
		return !d.comparison && d.format !== 'markdown';
	});

	/**
	 * Exports `doc()` as it is at each export. A schema saved beside the open file goes to
	 * `schemaSaved`, for the page to read it at once.
	 */
	constructor(
		ws: Workspace,
		doc: () => DocumentToExport,
		schemaSaved: (text: string) => void
	) {
		this.#ws = ws;
		this.#doc = doc;
		this.#schemaSaved = schemaSaved;
	}

	/**
	 * Exports the document as `as` says, unless it is refused (refusesExport). A page or a PDF of a file
	 * read in part holds that part alone, so it is asked about first.
	 */
	run(as: ExportAs) {
		if (refusesExport(this.#doc())) return;
		const { part } = this.#doc();
		if (part && (as === 'page' || as === 'pdf'))
			inBackground(this.#askedPart(as, part));
		else this.#start(as);
	}

	/** Exports `as` once the reader, told how much of the file goes out, goes on. */
	async #askedPart(as: ExportAs, part: DocumentPart) {
		const { value } = this.#doc().work;
		const yes = await ask(partQuestion(part));
		// Not where Back opened another document while the question was open.
		if (yes && this.#doc().work.value === value) this.#start(as);
	}

	#start(as: ExportAs) {
		// The browser's print dialog saves the PDF.
		if (as === 'pdf') printPage();
		else if (as === 'schema') inBackground(this.#schema());
		else inBackground(keepingFocus(() => this.#busyWhile(this.#file(as))));
	}

	/** Marks an export running until `work` ends. */
	async #busyWhile(work: Promise<void>) {
		this.busy = true;
		try {
			await work;
		} finally {
			this.busy = false;
		}
	}

	/** Saves the document as `as` says, then says what was left out of it. */
	async #file(as: FileExport) {
		const d = this.#doc();
		const at = this.#ws.current;
		const { notes } = await exportDocument(
			as,
			d,
			{
				runtime,
				catalogs: this.#ws.catalogs,
				locale: this.#ws.textLocale
			},
			this.asker,
			// Two folders may each have a report.md.
			at ? `${at.id}/${at.path}` : d.work.name
		);
		sayNotes(notes);
	}

	/** Says which masks of `d` hide nothing, once its schema is made. */
	async #sayMasks(d: DocumentToExport) {
		sayNotes(await maskNotesOf(d, await d.folder?.(), this.#ws.textLocale));
	}

	/** Asks before a schema is replaced; no too where Back opened another document while the question was open. */
	async #mayReplaceSchema(body: string): Promise<boolean> {
		const { work } = this.#doc();
		const { current } = this.#ws;
		const yes = await ask({
			title: t('app.schemaReplaceTitle'),
			body,
			yes: t('app.schemaReplaceNow')
		});
		return (
			yes && this.#ws.current === current && this.#doc().work.text === work.text
		);
	}

	/**
	 * Exports the data's JSON Schema, as `infer-schema` writes it: beside the open file, where the page
	 * reads it at once, else downloaded.
	 */
	async #schema() {
		const d = this.#doc();
		const { work } = d;
		const ws = this.#ws;
		const name = sidecarNames(work.name).schema;
		if (
			ws.current
			&& work.schema.trim()
			&& !(await this.#mayReplaceSchema(t('app.schemaReplace', { name })))
		)
			return;
		const made = checkedSchemaFile(work);
		inBackground(this.#sayMasks(d));
		let beside = false;
		if (ws.current) {
			let saved: BesideSaved | boolean = await ws.saveSidecar(
				'schema',
				made.text
			);
			if (saved === 'needs-pick')
				saved = await ws.pickSidecar('schema', made.text);
			if (!saved) return;
			// Another program wrote a schema there since the file was opened.
			if (typeof saved === 'object') {
				if (!(await this.#mayReplaceSchema(t('app.schemaReplace', { name }))))
					return;
				await ws.saveSidecar('schema', made.text, saved.changed);
			}
			beside = true;
			this.#schemaSaved(made.text);
		} else
			downloadFile(name, made.text, 'application/schema+json;charset=utf-8');
		this.schemaMade = {
			...made,
			name,
			went: beside ? 'beside' : 'downloads',
			of: work.name
		};
	}

	/**
	 * Makes the data's JSON Schema in the Schema tab, asking before it replaces the one there. The tab
	 * writes it beside an open file, as it writes what is typed into it.
	 */
	async makeSchemaInTab() {
		const d = this.#doc();
		if (refusesExport(d)) return;
		const { work } = d;
		const name = sidecarNames(work.name).schema;
		const onDisk = !!this.#ws.current;
		if (
			work.schema.trim()
			&& !(await this.#mayReplaceSchema(
				onDisk ? t('app.schemaReplace', { name }) : t('app.schemaReplaceTab')
			))
		)
			return;
		const made = checkedSchemaFile(work);
		inBackground(this.#sayMasks(d));
		this.#schemaSaved(made.text);
		// Written here, ahead of the tab's own save, to know whether a file holds it: one opened by itself has
		// no place for a schema until the reader picks it, which the tab offers.
		const saved = onDisk && (await this.#ws.saveSidecar('schema', made.text));
		const written = saved === 'saved' || saved === 'unchanged';
		// The reader watched the tab fill: a bar would only repeat it, unless a file was written or it has
		// values to point at.
		if (!written && !made.breaks.length && !made.more) {
			this.schemaMade = undefined;
			return;
		}
		this.schemaMade = {
			...made,
			name,
			went: written ? 'beside' : 'tab',
			of: work.name
		};
	}
}

/**
 * Makes the data's schema file, logging a check of the data against it that couldn't run: the schema
 * was made from this data, so only a bug in the generator or the checker stops it.
 */
function checkedSchemaFile({ value, auiOptions }: WorkDoc) {
	const made = schemaFile(value, { auiOptions });
	if (made.unchecked !== undefined)
		console.error('Schema self-check threw:', made.unchecked);
	return made;
}
