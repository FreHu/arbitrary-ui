import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { music } from '@arbitrary-ui/music/viewer';
import { diagrams } from '@arbitrary-ui/diagrams/viewer';
import { math } from '@arbitrary-ui/math/viewer';
import { images } from '@arbitrary-ui/images/viewer';
import { video } from '@arbitrary-ui/video/viewer';

/**
 * Lists the shipped plugins that have something to show in text, for a host only ever given text
 * (Orca's editor). The rest only open binary files, and leaving them out keeps their readers out of
 * that host's bundle.
 */
export const textPlugins: ViewerPlugin[] = [
	music,
	images,
	video,
	math,
	diagrams
];
