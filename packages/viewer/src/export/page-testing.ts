import { exportParts, type PageOptions, type PageSource } from './page';

/** Builds one self-contained page of `doc` as one text (exportParts), for specs of what a page holds. */
export const exportHtml = async (
	runtime: { js: string; css: string },
	doc: PageSource,
	o: PageOptions = {}
): Promise<string> => (await exportParts(runtime, doc, o)).parts.join('');
