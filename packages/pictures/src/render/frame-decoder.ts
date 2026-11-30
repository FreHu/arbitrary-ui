// Decodes an animated picture's frames through the browser's ImageDecoder (WebCodecs): each frame
// whole, the frames before it laid under it as the file says, not just the part it redraws.

/** Sets the height a frame's thumbnail is made at, in pixels: twice its box in the filmstrip. */
const THUMBNAIL_HEIGHT = 192;

/** Tells whether this browser decodes `type`'s frames one by one. */
export async function decodesFrames(type: string): Promise<boolean> {
	return (
		typeof ImageDecoder !== 'undefined'
		&& (await ImageDecoder.isTypeSupported(type))
	);
}

/**
 * Decodes one animated picture's frames, on request, by number. Once closed, a decode gives
 * undefined, also one that was under way: the view closes its decoder whenever its file changes,
 * and the frames it was waiting for are no longer wanted. That is no failure to tell the reader.
 */
export class FrameDecoder {
	readonly #decoder: ImageDecoder;
	#closed = false;

	constructor(blob: Blob, type: string) {
		this.#decoder = new ImageDecoder({ data: blob.stream(), type });
	}

	/** Decodes frame `index` (from 0) at its full size; the caller closes it. Undefined once closed. */
	async frame(index: number): Promise<VideoFrame | undefined> {
		if (this.#closed) return undefined;
		try {
			const { image } = await this.#decoder.decode({ frameIndex: index });
			if (!this.#closed) return image;
			image.close();
			return undefined;
		} catch (e) {
			// Closing rejects the decodes under way (Chrome: "AbortError: Aborted by failure").
			if (this.#closed) return undefined;
			throw e;
		}
	}

	/** Decodes frame `index` as a thumbnail THUMBNAIL_HEIGHT high, never larger than it is. Undefined once closed. */
	async thumbnail(index: number): Promise<ImageBitmap | undefined> {
		const frame = await this.frame(index);
		if (!frame) return undefined;
		try {
			const height = Math.min(THUMBNAIL_HEIGHT, frame.displayHeight);
			return await createImageBitmap(frame, {
				resizeHeight: height,
				resizeWidth: Math.max(
					1,
					Math.round((frame.displayWidth * height) / frame.displayHeight)
				),
				resizeQuality: 'high'
			});
		} finally {
			frame.close();
		}
	}

	close() {
		this.#closed = true;
		this.#decoder.close();
	}
}
