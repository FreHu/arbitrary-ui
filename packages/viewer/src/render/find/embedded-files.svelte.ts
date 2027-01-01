// Tells a find which files a markdown document's embeds show: each embed adds its file once it is read,
// and a find searches it with the document, at the place it shows.
import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
import type { UnusedMask } from '@arbitrary-ui/core/input/sidecar-options';
import { assignOwn } from '@arbitrary-ui/core/infer/record';

/** Describes a file an embed shows. */
export interface EmbeddedFile {
	/** Holds the place its value shows at, in the document (`['blocks', 3, 'value']`). */
	path: Path;
	/** Holds the file's path as the link writes it, from the document's folder. */
	file: string;
	/** Holds its value as shown, masks applied: a big Parquet file's first rows, a markdown file as its MarkdownDoc. */
	value: unknown;
	/** Tells whether masks cover any of its values (Searchable). */
	masks: () => boolean;
	/** Lists the masks of its own aui file that hide nothing in it. */
	unusedMasks: readonly UnusedMask[];
	/** Says its own first heading shows in place of the link's caption. */
	titled: boolean;
	/** Holds what the aui files beside the file say, the document's options over them, by paths in the document. */
	readonly auiOptions: AuiOptions;
	/** Holds what the file states itself, and its schema. */
	schemaOptions: AuiOptions;
}

/** Holds the files the embeds of one view show at the moment. */
export class EmbeddedFiles {
	#files = $state.raw<readonly EmbeddedFile[]>([]);

	get files() {
		return this.#files;
	}

	/** Adds a file an embed shows; returns what takes it out again. */
	add(file: EmbeddedFile): () => void {
		this.#files = [...this.#files, file];
		return () => (this.#files = this.#files.filter((f) => f !== file));
	}

	readonly auiOptions: AuiOptions = $derived.by(
		() => assignOwn({}, ...this.#files.map((f) => f.auiOptions)) as AuiOptions
	);
	readonly schemaOptions: AuiOptions = $derived.by(
		() =>
			assignOwn({}, ...this.#files.map((f) => f.schemaOptions)) as AuiOptions
	);
}
