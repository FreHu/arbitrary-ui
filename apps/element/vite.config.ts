// Builds <arbitrary-ui> into build/: one script, its stylesheet and fonts inside it, nothing to
// fetch. The demo page beside it (demo/) is copied in as it is.
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';

/**
 * Inlines the palette: the charts import palette.css for its colours, which a page build emits as a file of its own:
 * element.css holds it already, inside the shadow root, where a stylesheet beside the script
 * wouldn't reach.
 */
const paletteInSheet: Plugin = {
	name: 'palette-in-sheet',
	enforce: 'pre',
	transform: (_, id) => (/[\\/]palette\.css$/.test(id) ? '' : undefined)
};

export default defineConfig({
	...iifeBundle({
		dir: import.meta.dirname,
		entry: 'src/main.ts',
		name: 'arbitraryUiElement',
		fileName: 'arbitrary-ui.js'
	}),
	publicDir: join(import.meta.dirname, 'demo'),
	plugins: appPlugins({
		before: [paletteInSheet],
		// Components' own styles go where each is mounted, the shadow root, not into a file.
		compilerOptions: { css: 'injected' }
	})
});
