// Decides which of the files picked in the Explorer are compared.
import {
	isBinaryFile,
	isCssOfAnother,
	isSchemaOfAnother
} from '@arbitrary-ui/core/input/sidecar';

/**
 * Splits the files picked to compare, by name. `compared` marks those that go into the comparison:
 * every file the preview opens, whatever its extension, and aui files. The CSS and schema of another
 * picked file stay with it. `leftOut` lists those it can't show (an archive, a program), to be said.
 */
export function pickedToCompare(names: readonly string[]): {
	compared: boolean[];
	leftOut: string[];
} {
	return {
		compared: names.map(
			(n) =>
				!isBinaryFile(n)
				&& !isSchemaOfAnother(n, names)
				&& !isCssOfAnother(n, names)
		),
		leftOut: names.filter(isBinaryFile)
	};
}
