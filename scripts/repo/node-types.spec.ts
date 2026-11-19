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
];

/** Lists every file a package's tsconfig makes TypeScript load, its dependencies' types included. */
function loaded(dir: string): string[] {
	const config = ts.getParsedCommandLineOfConfigFile(
		path.join(root, dir, 'tsconfig.json'),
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
	it.each(BROWSER)(
		'stay out of %s',
		(dir) => {
			expect(loaded(dir).filter((f) => f.includes('/@types/node/'))).toEqual(
				[]
			);
		},
		60_000
	);
});
