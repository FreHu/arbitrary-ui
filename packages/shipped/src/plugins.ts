import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { parquet } from '@arbitrary-ui/parquet/viewer';
import { pdf } from '@arbitrary-ui/pdf/viewer';
import { spreadsheets } from '@arbitrary-ui/spreadsheets/viewer';
import { textPlugins } from './text-plugins';

/** Lists the plugins every host installs: a build adds its own here, its core half in core.ts, its styles in layout.css. */
export const shipped: ViewerPlugin[] = [
	...textPlugins,
	spreadsheets,
	parquet,
	pdf
];
