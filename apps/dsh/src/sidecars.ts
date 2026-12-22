// Core's sidecar reading and option merging, shared by the client and the Host half.
import { readAui } from '@arbitrary-ui/core/infer/aui';

export {
	auiFilesUsed,
	documentOptions,
	type AuiSources,
	type FileProblem
} from '@arbitrary-ui/core/input/sidecar-options';
export { readAui };
export { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
export { companionName } from '@arbitrary-ui/core/input/sidecar';
export type { AuiOptions, AuiFile } from '@arbitrary-ui/core/infer/aui';
export type { AuiFileUsed } from '@arbitrary-ui/core/input/sidecar-options';
export type { FolderAui } from '@arbitrary-ui/core/input/read-beside';

export type AuiFilesUsedResult = ReturnType<
	typeof import('@arbitrary-ui/core/input/sidecar-options').auiFilesUsed
>;

export function isInvalidAui(text: string | undefined): boolean {
	return !!readAui(text ?? '').invalid;
}
