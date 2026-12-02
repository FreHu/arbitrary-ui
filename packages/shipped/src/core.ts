import { musicCore } from '@arbitrary-ui/music/core';
import { diagramsCore } from '@arbitrary-ui/diagrams/core';
import { mathCore } from '@arbitrary-ui/math/core';
import { picturesCore } from '@arbitrary-ui/pictures/core';
import { parquetCore } from '@arbitrary-ui/parquet/core';
import { spreadsheetsCore } from '@arbitrary-ui/spreadsheets/core';
import { videoCore } from '@arbitrary-ui/video/core';
import type { Plugin } from '@arbitrary-ui/core/plugins';

/**
 * Holds the core halves of the shipped plugins (plugins.ts), for a host with no viewer: the VS Code
 * extension's Node side, which only needs their file types. A spec keeps the two lists alike.
 */
export const shippedCore: Plugin[] = [
	musicCore,
	picturesCore,
	videoCore,
	mathCore,
	diagramsCore,
	spreadsheetsCore,
	parquetCore
];
