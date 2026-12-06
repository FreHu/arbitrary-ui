// Builds the options schema with what the shipped plugins add, for a build step that writes it out, and the
// options table docs/aui-options.csv made from it.
import './install';
import { auiSchema } from '@arbitrary-ui/core/infer/aui-schema';
import { optionsCsv } from '@arbitrary-ui/core/infer/aui-options-table';

export { auiSchema };

/** Writes every option, with the shipped plugins' formats and views, as docs/aui-options.csv holds them. */
export const auiOptionsCsv = () => optionsCsv(auiSchema());
