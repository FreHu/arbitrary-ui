// Names a table or a grid of tiles for a screen reader, which lists them by name and says it as one is entered.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { keyLabel } from '@arbitrary-ui/core/infer/keys';
import type { RenderSettings } from './context';
import { isBlockPath } from './view-edits';

/** Names the view of what is at `path`: by the field it is under, else as the document. */
export function viewLabel(
	s: Pick<RenderSettings, 'format' | 'name'>,
	path: Path
): string | undefined {
	// A markdown file's own steps to a block name nothing its reader knows.
	const inside = isBlockPath(path) ? path.slice(3) : path;
	const field = inside.findLast((k) => typeof k === 'string');
	return field === undefined ? s.name : keyLabel(field, s.format);
}
