/**
 * Sets the size a thumbnail is made at, in pixels: enough to cover a gallery's 4:3 box at twice the
 * screen's density, whose thumbnails are about 9rem wide.
 */
export const THUMBNAIL = { width: 320, height: 240 };

/**
 * Makes a picture's thumbnail: decoded once, off the page's thread, and scaled to cover THUMBNAIL,
 * never up. An animated GIF gives its first frame. Rejects where the browser can't decode it.
 */
export async function thumbnailOf(blob: Blob): Promise<ImageBitmap> {
	const full = await createImageBitmap(blob);
	const scale = Math.min(
		1,
		Math.max(THUMBNAIL.width / full.width, THUMBNAIL.height / full.height)
	);
	if (scale === 1) return full;
	try {
		return await createImageBitmap(full, {
			resizeWidth: Math.max(1, Math.round(full.width * scale)),
			resizeHeight: Math.max(1, Math.round(full.height * scale)),
			resizeQuality: 'high'
		});
	} finally {
		full.close();
	}
}
