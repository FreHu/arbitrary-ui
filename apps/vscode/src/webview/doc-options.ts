// Works out one data file's options from what the host sent beside it, as every host does (documentOptions).
import { documentOptions } from '@arbitrary-ui/core/input/sidecar-options';
import type { DocMessage } from '../protocol';

/**
 * Works out the options of the file a `doc` message carries, without the text's comments: the
 * shared Viewer lays those in from its own read. Its problems name each file where it was read.
 */
export const docOptions = (
	m: Pick<
		DocMessage,
		| 'name'
		| 'auiText'
		| 'folderAui'
		| 'schema'
		| 'schemaPath'
		| 'schemaFiles'
		| 'language'
	>
) =>
	documentOptions({
		aui: m.auiText,
		folders: m.folderAui,
		schema: m.schema,
		schemaFiles: m.schemaFiles,
		language: m.language,
		names: { data: m.name, schema: m.schemaPath }
	});
