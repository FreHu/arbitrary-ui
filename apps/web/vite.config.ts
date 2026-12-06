import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, searchForWorkspaceRoot, type Plugin } from 'vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteDevtools } from '@sveltejs/vite-devtools-svelte';
import { devFiles } from '../../scripts/dev-files.ts';
import { freezeSink } from '../../scripts/freeze-sink.ts';
import { appPlugins } from '../../scripts/vite-common.ts';
import { CSP_DIRECTIVES } from './src/csp.ts';

const VSCODE_MEDIA = join(import.meta.dirname, '..', 'vscode', 'media');

/**
 * Serves the VS Code extension's README images at /vscode/media/. The Marketplace shows a README's
 * images only from an https address, and VS Code shows the Marketplace's copy of it; the VSIX's own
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
	plugins: appPlugins({
		// Svelte DevTools at /.svelte-devtools/ while serving; adds nothing to a build.
		before: [freezeSink(), devFiles(), vscodeMedia, svelteDevtools()],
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
			csp: { mode: 'hash', directives: CSP_DIRECTIVES },
			prerender: {
				// /dev/ pages exist only on the dev server: nothing links them, so a build writes none.
				handleUnseenRoutes: ({ routes, message }) => {
					if (routes.some((r) => !r.startsWith('/dev/')))
						throw new Error(message);
				}
			}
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
