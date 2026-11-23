import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { spreadsheetsCore } from './core';

/** Opens Excel workbooks as a table per sheet; the viewer's own tables show them. */
export const spreadsheets: ViewerPlugin = { ...spreadsheetsCore };
