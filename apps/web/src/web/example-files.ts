/**
 * Reads the file an example's data names (`./cover.png`) from the files shipped beside it, undefined for
 * none. A leading `./` is the example's own folder, which is where they all are.
 */
export function exampleFile(
	example: { beside?: Record<string, () => Promise<Blob>> } | undefined,
	path: string
): Promise<Blob> | undefined {
	return example?.beside?.[path.replace(/^\.?\//, '')]?.();
}
