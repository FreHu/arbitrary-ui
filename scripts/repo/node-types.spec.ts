import path from 'node:path';
// TypeScript 6: 7 has another API (docs/development.md, "Two TypeScripts").
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');

/**
 * Lists the packages whose code runs in a browser. With Node's types in their program, `Buffer` or
 * `node:fs` would type-check and fail only when it runs. A dependency's own types can bring them
 * in (`/// <reference types="node" />`), whatever a tsconfig's `types` says.
 */
const BROWSER = [
	'packages/core',
	'packages/viewer',
	'packages/music',
	'packages/images',
	'packages/video',
	'packages/pdf',
	'packages/math',
	'packages/diagrams',
	'packages/shipped',
	'packages/examples'
].map((dir) => `${dir}/tsconfig.json`);

/**
 * Parses each file once for every program: the tsconfigs share most of what they load (core's
 * sources, Svelte's and Vite's types), and parsing is what building a program costs.
 */
const parsed = new Map<string, ts.SourceFile | undefined>();
function hostFor(options: ts.CompilerOptions): ts.CompilerHost {
	const host = ts.createCompilerHost(options);
	const parse = host.getSourceFile.bind(host);
	host.getSourceFile = (fileName, language, ...rest) => {
		const key = `${fileName}|${JSON.stringify(language)}`;
		if (!parsed.has(key)) parsed.set(key, parse(fileName, language, ...rest));
		return parsed.get(key);
	};
	return host;
}

/** Lists every file a tsconfig makes TypeScript load, its dependencies' types included. */
function loaded(tsconfig: string): string[] {
	const config = ts.getParsedCommandLineOfConfigFile(
		path.join(root, tsconfig),
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: (d) => {
				throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
			}
		}
	)!;
	return ts
		.createProgram(config.fileNames, config.options, hostFor(config.options))
		.getSourceFiles()
		.map((f) => f.fileName);
}

describe("Node's types", () => {
	// tsconfig.browser.json: the packages together, as `npm run check` checks them.
	it.each([...BROWSER, 'tsconfig.browser.json'])(
		'stay out of %s',
		(tsconfig) => {
			expect(
				loaded(tsconfig).filter((f) => f.includes('/@types/node/'))
			).toEqual([]);
		},
		60_000
	);
});
