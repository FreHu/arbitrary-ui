// Names the renderer's files that vite.export.config.ts writes into static/export and an export
// inlines: named once for the build, the app and the size probe. No imports, so the build's
// config can load it.

/** Holds the files' shared name, as Vite's library build takes it for the stylesheet. */
export const RUNTIME_NAME = 'runtime';

export const RUNTIME_FILES = {
	js: `${RUNTIME_NAME}.js`,
	css: `${RUNTIME_NAME}.css`
} as const;
