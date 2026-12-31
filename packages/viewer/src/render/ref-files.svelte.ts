// Follows `$ref`s to other files in the data's folder, read through the host (RenderSettings.localFile).
import { valueAtPointer } from '@arbitrary-ui/core/infer/guards';
import {
	resolveRef,
	type Resolved
} from '@arbitrary-ui/core/infer/schema/refs';
import { withCanonicalRefs } from '@arbitrary-ui/core/infer/schema/schema-refs';
import { parseResponse } from '@arbitrary-ui/core/infer/wire';
import { textOfBlob } from '@arbitrary-ui/core/input/text-in';
import { baseName } from '@arbitrary-ui/core/input/file-name';
import type { LocalFile } from './context';
import { inBackground } from './in-background';

/** Marks a file the folder doesn't have. */
const MISSING = Symbol('missing');
type Read = { value: unknown } | typeof MISSING;

/**
 * Holds each host's files read so far, by path: what they hold, or MISSING; a read started holds
 * undefined. Plain maps: state made inside the derived that first asks wouldn't tell that derived of
 * a change, so `loaded` does.
 */
const read = new WeakMap<LocalFile, Map<string, Read | undefined>>();
/** Counts the files read: what resolves a reference reads it, and runs again when one arrives. */
let loaded = $state(0);

/**
 * Gives the file at `path` as read through `localFile`, its `$ref`s rewritten from the data's folder
 * (`#/x` in `defs/a.json` becomes `defs/a.json#/x`). Undefined until it has been read, or where it
 * couldn't be (a read error, text that doesn't parse): the reference then stays unfollowed.
 */
function fileAt(localFile: LocalFile, path: string): Read | undefined {
	void loaded;
	let files = read.get(localFile);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- `loaded` tells of changes (see `read`)
	if (!files) read.set(localFile, (files = new Map()));
	if (!files.has(path)) {
		files.set(path, undefined);
		const into = files;
		const done = (r: Read) => {
			into.set(path, r);
			loaded++;
		};
		inBackground(
			(async () => {
				const blob = await localFile(path);
				if (!blob) return done(MISSING);
				const doc = parseResponse(await textOfBlob(blob), baseName(path));
				done({ value: withCanonicalRefs(doc.value, path) });
			})().catch(() => {
				// Unread or unparsed: its references stay "another file", as without a folder.
			})
		);
	}
	return files.get(path);
}

/**
 * Resolves a reference as resolveRef does, and one to another file in the data's folder
 * (`defs/common.json#/Money`) in that file, read through `localFile`. Such a reference stays
 * external until the file is read, and without a folder; a file or place the folder lacks is not found.
 */
export function resolveAnyRef(
	ref: string,
	root: unknown,
	ids: Map<string, unknown>,
	localFile: LocalFile | undefined
): Resolved {
	const target = resolveRef(ref, root, ids);
	if (target.found || !target.file || !localFile) return target;
	const { path, pointer } = target.file;
	const file = fileAt(localFile, path);
	if (file === undefined) return target;
	const hit = file !== MISSING && valueAtPointer(file.value, pointer);
	if (!hit) return { found: false, label: target.label, external: false };
	return {
		found: true,
		value: hit.value,
		label: pointer.at(-1) ?? baseName(path)
	};
}
