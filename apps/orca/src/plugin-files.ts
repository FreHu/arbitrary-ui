// Writes the plugin's manifest and the editor's pages into the build. Orca tells a text editor
// neither the file's name nor its suffix, and the viewer reads markdown, YAML, TOML, CSV and XML by
// name: each group of suffixes read alike gets an editor of its own, whose page names one of them on
// `<html data-file-type>`. Orca takes at most 16 editors a plugin, hence groups, not a page a suffix.

/** Describes the one editor the source manifest declares, with its pages in place of its suffixes. */
interface EditorTemplate {
	id: string;
	/** Lists, by the suffix a page names, the suffixes it opens. */
	pages: Record<string, string[]>;
	[field: string]: unknown;
}

interface Manifest {
	contributes: { customEditors: EditorTemplate[] };
	[field: string]: unknown;
}

/** Gives the page an editor opens for files read as `.<type>` ones are. */
export const editorPage = (type: string) => `<!doctype html>
<html data-file-type="${type}">
	<head>
		<meta charset="utf-8" />
		<link rel="stylesheet" href="aui.css" />
	</head>
	<body>
		<div id="app"></div>
		<script src="aui.js"></script>
	</body>
</html>
`;

/**
 * Expands the source manifest's editor into one per page, each opening the suffixes the page lists;
 * gives the manifest and those pages by their path in the plugin.
 */
export function pluginFiles(source: Manifest): Record<string, string> {
	const editors = source.contributes.customEditors.flatMap(
		({ pages, ...template }) =>
			Object.keys(pages).map((type) => ({
				type,
				entry: {
					...template,
					id: `${template.id}-${type}`,
					extensions: pages[type],
					entry: `editor/${type}.html`
				}
			}))
	);
	const manifest = {
		...source,
		contributes: {
			...source.contributes,
			customEditors: editors.map((e) => e.entry)
		}
	};
	return {
		'orca-plugin.json': `${JSON.stringify(manifest, null, '\t')}\n`,
		...Object.fromEntries(
			editors.map((e) => [e.entry.entry, editorPage(e.type)])
		)
	};
}
