// Finds the picture an object is about, as an opened picture file's document is: shown large, not
// as a thumbnail among its details.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { statedType } from '@arbitrary-ui/core/infer/values/media';
import { pictureSource } from './gallery';

/**
 * Finds the key of the picture an object describes: its picture field, the object stating an image
 * media type for it (pictureDocument's `picture` and `mimeType`). Else undefined.
 */
export function subjectPicture(o: unknown): string | undefined {
	if (!isPlainObject(o) || !statedType(o)?.startsWith('image/'))
		return undefined;
	return Object.keys(o).find((k) => !!pictureSource(o, k));
}
