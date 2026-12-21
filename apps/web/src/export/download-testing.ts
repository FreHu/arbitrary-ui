import type { ExportedDoc } from '@arbitrary-ui/viewer/export/page';
import type * as Download from './download';

/** Holds every page an export handed to `downloadPage`, in order. */
export const exported: ExportedDoc[] = [];

/**
 * Stands in for download.ts in specs, which saves nothing: the pages are kept in `exported`.
 * `vi.mock('…/export/download.ts', () => import('…/export/download-testing.ts'))`.
 */
export const downloadPage: typeof Download.downloadPage = (doc) => {
	exported.push(doc);
	return Promise.resolve();
};
export const downloadDataCopy: typeof Download.downloadDataCopy = () => {};
/** Holds the files each zip export was handed, in order. */
export const zipped: Parameters<typeof Download.downloadWorkFiles>[1][] = [];
export const downloadWorkFiles: typeof Download.downloadWorkFiles = (
	_title,
	files
) => {
	zipped.push(files);
	return Promise.resolve();
};
