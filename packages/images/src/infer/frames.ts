// Recognizes an animated image's frames in its document (imageDocument's `animation`), for the
// filmstrip that shows each one above their table.
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { statedType } from '@arbitrary-ui/core/infer/values/media';
import type { PluginViewContext } from '@arbitrary-ui/core/plugins';
import { imageSource, type ImageSource } from './gallery';
import { subjectImage } from './subject';

/** Holds what the filmstrip draws: the image's file, its media type and shape, and when each frame starts. */
export interface FramesModel {
	source: ImageSource;
	mimeType: string;
	/** Holds width over height, for a frame's box before it is drawn. */
	ratio: number;
	startsMs: number[];
}

/**
 * Finds the frames of the animation an image's document holds: its `animation`, beside the image
 * it is about. Else undefined.
 */
export function framesOf(
	value: unknown,
	c: PluginViewContext
): FramesModel | undefined {
	if (c.key !== 'animation' || !isPlainObject(value)) return undefined;
	const frames = value.frames;
	if (!Array.isArray(frames) || frames.length < 2) return undefined;
	const key = subjectImage(c.parent);
	const source = key === undefined ? undefined : imageSource(c.parent, key);
	const mimeType = statedType(c.parent);
	if (!source || !mimeType) return undefined;
	const { width, height } = c.parent as Record<string, unknown>;
	return {
		source,
		mimeType,
		ratio:
			typeof width === 'number' && typeof height === 'number' && height > 0
				? width / height
				: 4 / 3,
		startsMs: frames.map((f) =>
			isPlainObject(f) && typeof f.startMs === 'number' ? f.startMs : 0
		)
	};
}
