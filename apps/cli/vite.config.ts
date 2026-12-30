// Builds the command into build/cli.mjs: Node, one file, the workspace packages bundled in (they
// ship as TypeScript source, and core's runes modules need Svelte's compiler). The export
// renderer (`npm run build:export`) and the options schema go in as text, as they are at build.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { auiSchemaJson } from '../../scripts/aui-schema.ts';
import { appPlugins, nodeBundle } from '../../scripts/vite-common.ts';
import { chatPage } from '../chat/page.ts';
import { RUNTIME_FILES } from '../web/src/export/runtime-files.ts';
import pkg from './package.json' with { type: 'json' };
import { buildVersion, type Checkout } from './src/build-version.ts';

const RUNTIME_DIR = join(import.meta.dirname, '..', 'web', 'static', 'export');
const CHAT_DIR = join(import.meta.dirname, '..', 'chat', 'build');
const ID = 'virtual:cli-assets';

/** Asks git what is being built: the commit, its release tag, whether tracked files changed. */
function checkout(): Checkout {
	const git = (...args: string[]) => {
		try {
			return execFileSync('git', args, {
				cwd: import.meta.dirname,
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			}).trim();
		} catch {
			return null;
		}
	};
	return {
		commit: git('rev-parse', '--short', 'HEAD'),
		tag: git('describe', '--tags', '--exact-match', 'HEAD'),
		dirty: !!git('status', '--porcelain', '--untracked-files=no')
	};
}

/**
 * Provides `virtual:cli-assets`: the renderer an exported page inlines, the page a chat shows, the options schema, and the
 * version `--version` prints (buildVersion). The renderer's own notices and SBOM go beside the
 * command's, since its packages ship in it too.
 */
const cliAssets: Plugin = {
	name: 'cli-assets',
	resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
	async load(id) {
		if (id !== `\0${ID}`) return;
		const file = (f: string) => {
			const path = join(RUNTIME_DIR, f);
			if (!existsSync(path))
				this.error(`${path} is missing: run npm run build:export first.`);
			return readFileSync(path, 'utf8');
		};
		const runtime = {
			js: file(RUNTIME_FILES.js),
			css: file(RUNTIME_FILES.css)
		};
		const chat = (f: string) => {
			const path = join(CHAT_DIR, f);
			if (!existsSync(path))
				this.error(`${path} is missing: run npm run build:chat first.`);
			return readFileSync(path, 'utf8');
		};
		return `export const runtime = ${JSON.stringify(runtime)};
export const chat = ${JSON.stringify(chatPage(chat('chat.js'), chat('chat.css')))};
export const auiSchema = ${JSON.stringify(await auiSchemaJson())};
export const version = ${JSON.stringify(buildVersion(pkg.version, checkout()))};`;
	},
	generateBundle() {
		for (const f of ['THIRD-PARTY-NOTICES.txt', 'sbom.cdx.json'])
			for (const [folder, dir] of [
				['export-renderer', RUNTIME_DIR],
				['chat-page', CHAT_DIR]
			])
				this.emitFile({
					type: 'asset',
					fileName: `${folder}/${f}`,
					source: readFileSync(join(dir, f), 'utf8')
				});
	}
};

export default defineConfig({
	...nodeBundle({
		dir: import.meta.dirname,
		entry: 'src/cli.ts',
		format: 'es',
		fileName: 'cli.mjs',
		banner: '#!/usr/bin/env node'
	}),
	plugins: appPlugins({
		icons: false,
		server: true,
		// The command renders no component: its runes modules (a table's state for `report`) run as
		// in a browser, each derived value worked out once.
		asClient: true,
		before: [cliAssets]
	})
});
