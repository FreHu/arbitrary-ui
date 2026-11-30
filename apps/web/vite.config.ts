import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, searchForWorkspaceRoot, type Plugin } from 'vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteDevtools } from '@sveltejs/vite-devtools-svelte';
import { freezeSink } from '../../scripts/freeze-sink.ts';
import { appPlugins } from '../../scripts/vite-common.ts';
import { CSP_DIRECTIVES } from './src/csp.ts';

const VSCODE_MEDIA = join(import.meta.dirname, '..', 'vscode', 'media');

/**
 * Serves the VS Code extension's README pictures at /vscode/media/. The Marketplace shows a README's
 * pictures only from an https address, and VS Code shows the Marketplace's copy of it; the VSIX's own
 * files aren't served. `npm run package:vscode` points the README's links here (`--baseImagesUrl`).
 */
const vscodeMedia: Plugin = {
	name: 'vscode-media',
	apply: 'build',
	generateBundle() {
		if (this.environment.name !== 'client') return;
		for (const f of readdirSync(VSCODE_MEDIA))
			this.emitFile({
				type: 'asset',
				fileName: `vscode/media/${f}`,
				source: readFileSync(join(VSCODE_MEDIA, f))
			});
	}
};

export default defineConfig({
	// Vite DevTools: a floating handle that opens a dock, with Svelte DevTools as one of its panels.
	devtools: { apply: 'serve' },
	plugins: appPlugins({
		// Svelte DevTools, in the Vite DevTools dock and at /.svelte-devtools/ while serving; adds
		// nothing to a build.
		before: [freezeSink(), vscodeMedia, svelteDevtools()],
		framework: sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Plain files on any static host: there is no server to send a document to. Every page
			// is written out at build time (the landing page, the app's shell), so no fallback page,
			// which would be written over the landing page's index.html.
			adapter: adapter(),
			csp: { mode: 'hash', directives: CSP_DIRECTIVES }
		})
	}),
	// The packages ship as TypeScript source with extensionless imports: only Vite resolves them,
	// so prerendering (/about) bundles them rather than handing them to Node.
	ssr: { noExternal: [/^@arbitrary-ui\//] },
	// scripts/lib/app.ts expects the dev server here.
	server: {
		port: 5317,
		// The packages sit beside the app, outside its folder.
		fs: { allow: [searchForWorkspaceRoot(process.cwd())] }
	}
});
