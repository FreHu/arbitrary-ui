import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { music } from '@arbitrary-ui/music/viewer';
import { diagrams } from '@arbitrary-ui/diagrams/viewer';
import { math } from '@arbitrary-ui/math/viewer';
import { pictures } from '@arbitrary-ui/pictures/viewer';
import { parquet } from '@arbitrary-ui/parquet/viewer';
import { spreadsheets } from '@arbitrary-ui/spreadsheets/viewer';
import { video } from '@arbitrary-ui/video/viewer';

/** Lists the plugins every host installs: a build adds its own here, its core half in core.ts, its styles in layout.css. */
export const shipped: ViewerPlugin[] = [
	music,
	pictures,
	video,
	math,
	diagrams,
	spreadsheets,
	parquet
];
