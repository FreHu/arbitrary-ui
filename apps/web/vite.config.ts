import { defineConfig, searchForWorkspaceRoot } from 'vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { freezeSink } from '../../scripts/freeze-sink.ts';
import { monacoSlim } from '../../scripts/monaco-slim.ts';
import { appPlugins } from '../../scripts/vite-common.ts';
import { CSP_DIRECTIVES } from './src/csp.ts';
import { EDITOR_LANGUAGES } from './src/web/editor/languages.ts';

export default defineConfig({
	plugins: appPlugins({
		before: [freezeSink(), monacoSlim(EDITOR_LANGUAGES)],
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
