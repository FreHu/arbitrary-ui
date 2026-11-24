/** Lists the ways to export, as the menu orders them. */
export const EXPORT_AS = ['page', 'pdf', 'files', 'fields', 'schema'] as const;
export type ExportAs = (typeof EXPORT_AS)[number];
