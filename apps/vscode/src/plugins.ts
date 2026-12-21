// Lists the shipped plugins the extension installs: all but PDF. VS Code opens a PDF in its own
// preview, from the Explorer and from a link in ours alike, so the extension claims none.
import { shippedCore } from '@arbitrary-ui/shipped/core';

/** Names the plugins VS Code leaves out, its own preview showing what they would. */
const LEFT_OUT = new Set(['pdf']);

/** Tells whether the extension installs a plugin. */
export const inVsCode = (p: { name: string }) => !LEFT_OUT.has(p.name);

/** Holds the core halves the extension's host installs: the file types it counts as data. */
export const vscodeCore = shippedCore.filter(inVsCode);
