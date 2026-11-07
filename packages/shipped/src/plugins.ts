import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { music } from '@arbitrary-ui/music/viewer';

/** The plugins every host installs: a build adds its own here, its core half in core.ts, its styles in layout.css. */
export const shipped: ViewerPlugin[] = [music];
