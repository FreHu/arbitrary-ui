// The shape of an example the generator writes: its file, its data and what goes beside it.
import { type BlockFile } from './markdown-page.ts';

export interface Example {
	file: string;
	data?: unknown;
	/** Holds raw JSON, for content a JS value can't hold (duplicate keys, exact big integers). */
	text?: string;
	auiOptions?: unknown;
	css?: string;
	/** Holds a JSON Schema written beside the data as `name.schema.json`. */
	schema?: unknown;
	/** Holds the schema files its `$ref`s point to, written beside it by name; examples may share one. */
	schemaFiles?: Record<string, unknown>;
	/** Holds data in another format, written as is with its extension: `name.csv`, `name.log`. */
	raw?: { ext: string; text: string };
	/** Holds its own labels in every language, written beside the data as `name.labels.json`. */
	labels?: unknown;
	/** Holds a folder of files by name, loaded together as one comparison. */
	files?: Record<string, unknown>;
	/** Holds a markdown page's blocks as files of their own, written to `blocks/<page>/` (markdownPage). */
	blocks?: Record<string, BlockFile>;
}
