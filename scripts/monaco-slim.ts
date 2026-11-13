import type { Plugin } from 'vite';

/**
 * Monaco's entry registers every language it ships, and the TypeScript and HTML ones bring
 * workers of 7 and 0.7 MB that the editor never starts. This drops every language not in `keep`
 * from that entry at build time, so the files aren't built, deployed or cached by installed
 * copies. Dev doesn't run it: a language missing from `keep` highlights in dev and not in the
 * build. Filtering Monaco's own entry, rather than listing its editor features by hand, keeps
 * every feature an upgrade adds.
 */
export function monacoSlim(keep: readonly string[]): Plugin {
	const kept = keep.join('|');
	const unused = [
		// The language client for remote language servers: nothing here talks to one.
		/external\/monaco-lsp-client/,
		new RegExp(`/languages/definitions/(?!(${kept})/)`),
		new RegExp(`/languages/features/(?!(${kept})/)`)
	];
	return {
		name: 'monaco-slim',
		// Dev pre-bundles Monaco whole and never builds the workers it doesn't start; only the
		// build emits them.
		apply: 'build',
		transform(code, id) {
			if (!/monaco-editor[\\/]esm[\\/]vs[\\/]index\.js$/.test(id)) return;
			const out: string[] = [];
			const dropped = new Set<string>();
			for (const line of code.split('\n')) {
				// `import * as x from '…'` drops the matching `export { x as … }` too.
				const ns = /^import \* as (\w+) from '([^']+)'/.exec(line);
				if (ns && unused.some((r) => r.test(ns[2]))) {
					dropped.add(ns[1]);
					continue;
				}
				const ref = /^export \{ (\w+) as \w+ \};$/.exec(line);
				if (ref && dropped.has(ref[1])) continue;
				if (/^import '/.test(line) && unused.some((r) => r.test(line)))
					continue;
				out.push(line);
			}
			return { code: out.join('\n'), map: null };
		}
	};
}
