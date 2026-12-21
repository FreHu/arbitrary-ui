/**
 * Sets the size a thumbnail is made at, in pixels: enough to cover a gallery's 4:3 box at twice the
 * screen's density, whose thumbnails are about 9rem wide.
 */
export const THUMBNAIL = { width: 320, height: 240 };

/**
 * Draws a bitmap into its canvas at the bitmap's own size, CSS fitting it to the box; again each
 * time the bitmap changes. An attachment: `{@attach drawBitmap(bitmap)}`.
 */
export const drawBitmap =
	(bitmap: ImageBitmap) => (canvas: HTMLCanvasElement) => {
		canvas.width = bitmap.width;
		canvas.height = bitmap.height;
		canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
	};

/**
 * Makes an image's thumbnail: decoded once, off the page's thread, and scaled to cover THUMBNAIL,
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
