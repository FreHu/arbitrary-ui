// Names a table or a grid of tiles for a screen reader, which lists them by name and says it as one is entered.
import type { Path } from '@arbitrary-ui/core/infer/aui';
import { nearestLabel } from './field-label';
import type { RenderSettings } from './context';

/** Names the view of what is at `path`: by the field it is under, else as the document. */
export function viewLabel(s: RenderSettings, path: Path): string | undefined {
	return nearestLabel(s, path) ?? s.name;
}
