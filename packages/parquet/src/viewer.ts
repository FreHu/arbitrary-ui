import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { parquetCore } from './core';

/** Opens Parquet files as their table; the viewer's own tables show it. */
export const parquet: ViewerPlugin = { ...parquetCore };
