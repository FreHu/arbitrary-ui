import type { ViewerPlugin } from './plugins';
import { music } from './render/music';

/** The plugins every host installs: a build adds its own here. */
export const shipped: ViewerPlugin[] = [music];
