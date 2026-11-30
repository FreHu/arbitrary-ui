/** Lists the ways to export, as the menu orders them. */
export const EXPORT_AS = ['page', 'pdf', 'files', 'fields', 'schema'] as const;
export type ExportAs = (typeof EXPORT_AS)[number];

/** Says which ways this document can be exported: the ways every document can aren't named in `can`. */
export function exportAllowed(
	can: Record<'fields' | 'schema', boolean>
): Record<ExportAs, boolean> {
	return { page: true, pdf: true, files: true, ...can };
}

/** Picks the choice made last time, unless this document can't be exported so: then the page. */
export function exportNext(
	picked: ExportAs,
	allowed: Record<ExportAs, boolean>
): ExportAs {
	return allowed[picked] ? picked : 'page';
}
