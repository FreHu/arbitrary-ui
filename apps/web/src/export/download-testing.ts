import type {
	ExportedDoc,
	PageOptions
} from '@arbitrary-ui/viewer/export/page';
import type * as Download from './download';

/** Holds every page an export handed to `downloadPage`, in order. */
export const exported: ExportedDoc[] = [];
/** Holds what each of those pages was built with: the folder it takes files from, and what masks hide. */
export const exportedWith: PageOptions[] = [];

/**
 * Stands in for download.ts in specs, which saves nothing: the pages are kept in `exported`.
 * `vi.mock('…/export/download.ts', () => import('…/export/download-testing.ts'))`.
 */
export const downloadPage: typeof Download.downloadPage = (doc, o = {}) => {
	exported.push(doc);
	exportedWith.push(o);
	return Promise.resolve([]);
};
/** Holds each copy with added columns an export was handed, in order. */
export const copied: Parameters<typeof Download.downloadDataCopy>[0][] = [];
export const downloadDataCopy: typeof Download.downloadDataCopy = (copy) => {
	copied.push(copy);
};
/** Holds the files each zip export was handed, in order. */
export const zipped: Parameters<typeof Download.downloadWorkFiles>[1][] = [];
export const downloadWorkFiles: typeof Download.downloadWorkFiles = (
	_title,
	files
) => {
	zipped.push(files);
	return Promise.resolve();
};
