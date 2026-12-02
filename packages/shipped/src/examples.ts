import type { Example } from '@arbitrary-ui/core/examples';
import { musicExamples } from '@arbitrary-ui/music/examples/index';
import { picturesExamples } from '@arbitrary-ui/pictures/examples/index';
import { parquetExamples } from '@arbitrary-ui/parquet/examples/index';
import { spreadsheetsExamples } from '@arbitrary-ui/spreadsheets/examples/index';

/**
 * Holds the shipped plugins' examples, by plugin name: a build lists a plugin's here beside it in
 * plugins.ts. Only a host with an example library imports this (the web app): a single-file build
 * (the exported page, the VS Code webview) can't split code, so it would carry every example inlined.
 */
export const shippedExamples: Record<string, Example[]> = {
	music: musicExamples,
	pictures: picturesExamples,
	spreadsheets: spreadsheetsExamples,
	parquet: parquetExamples
};
