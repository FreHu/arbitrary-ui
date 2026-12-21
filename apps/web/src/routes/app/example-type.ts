// Names what the examples list's badge says about an example.
import type { ExampleGroup } from '@arbitrary-ui/examples';
import { isDataFile } from '@arbitrary-ui/core/input/sidecar';
import { LANGUAGE_TAG } from '@arbitrary-ui/core/infer/guards';
import {
	baseName,
	extensionOf,
	fileStem
} from '@arbitrary-ui/core/input/file-name';

/** Matches a file named by a language alone, as a catalog is: `cs.yaml`. */
const LANGUAGE_NAME = new RegExp(`^${LANGUAGE_TAG}$`, 'i');

type Example = ExampleGroup['examples'][number];

/**
 * Names the type an example's badge shows, as what its page shows: `diff` for files compared (the
 * comparisons' category, or a language's catalogs side by side), else the extension a folder's data
 * files share. Whether other files compare shows only once they load, so the badge doesn't guess it.
 * Undefined leaves the badge to the example's own file name.
 */
export function exampleType(e: Example): string | undefined {
	const names = Object.keys({ ...e.files, ...e.openedFiles });
	if (
		e.category === 'comparisons'
		|| (names.length > 0
			&& names.every((n) => LANGUAGE_NAME.test(fileStem(baseName(n)))))
	)
		return 'diff';
	if (!names.length) return undefined;
	const kinds = new Set(names.filter(isDataFile).map(extensionOf));
	return kinds.size === 1 ? [...kinds][0] : undefined;
}
