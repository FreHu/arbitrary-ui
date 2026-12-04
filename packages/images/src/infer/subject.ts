// Finds the image an object is about, as an opened image file's document is: shown large, not
// as a thumbnail among its details.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { statedType } from '@arbitrary-ui/core/infer/values/media';
import { imageSource } from './gallery';

/**
 * Finds the key of the image an object describes: its image field, the object stating an image
 * media type for it (imageDocument's `image` and `mimeType`). Else undefined.
 */
export function subjectImage(o: unknown): string | undefined {
	if (!isPlainObject(o) || !statedType(o)?.startsWith('image/'))
		return undefined;
	return Object.keys(o).find((k) => !!imageSource(o, k));
}
