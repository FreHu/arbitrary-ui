// Builds the browser half into one self-contained client.js, wrapped in the module registration
// DeepSeek Harness's client loader expects.
import { defineConfig, type Plugin } from 'vite';
import { appPlugins, iifeBundle } from '../../scripts/vite-common.ts';

/** Chart components import palette.css and charts.css themselves; the page sheet carries both. */
const paletteInSheet: Plugin = {
	name: 'palette-in-sheet',
	enforce: 'pre',
	transform: (_, id) =>
		/[\\/](?:palette|charts)\.css$/.test(id) ? '' : undefined
};

const banner = `window.__ModuleLoader__.load({
  id: 'dsh-arbitrary-ui',
  factory(require) {
    const React = require('react')`;

const footer = `    return AuiDsh.create(React)
  },
})`;

const wrapInModuleLoader = (): Plugin => ({
	name: 'dsh-module-loader',
	enforce: 'post',
	renderChunk(code) {
		return `${banner}\n${code}\n${footer}`;
	}
});

const bundle = iifeBundle({
	dir: import.meta.dirname,
	entry: 'src/client.ts',
	name: 'AuiDsh',
	fileName: 'client.js',
	outDir: 'build'
});

export default defineConfig({
	...bundle,
	build: { ...bundle.build, emptyOutDir: false },
	plugins: [
		appPlugins({
			compilerOptions: { css: 'injected' },
			before: [paletteInSheet]
		}),
		wrapInModuleLoader()
	]
});
