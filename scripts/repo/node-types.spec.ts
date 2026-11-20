import path from 'node:path';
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
	'packages/pictures',
	'packages/video',
	'packages/math',
	'packages/diagrams',
	'packages/shipped',
	'packages/examples'
].map((dir) => `${dir}/tsconfig.json`);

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
		.createProgram(config.fileNames, config.options)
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
