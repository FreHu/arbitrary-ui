import type { Page } from 'playwright';

/**
 * Encodes a PNG anew, `width` pixels wide where given, its shape kept. Chromium does it in `page`,
 * so no image library is needed.
 */
export async function encodeImage(
	page: Page,
	png: Buffer,
	to: { type: 'image/webp' | 'image/jpeg'; quality: number; width?: number }
): Promise<{ data: Buffer; width: number; height: number }> {
	const out = await page.evaluate(
		async ({ png, to: { type, quality, width } }) => {
			const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
			const bitmap = await createImageBitmap(
				new Blob([bytes], { type: 'image/png' }),
				width ? { resizeWidth: width, resizeQuality: 'high' } : {}
			);
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
			const blob = await canvas.convertToBlob({ type, quality });
			let s = '';
			for (const b of new Uint8Array(await blob.arrayBuffer()))
				s += String.fromCharCode(b);
			return { data: btoa(s), width: bitmap.width, height: bitmap.height };
		},
		{ png: png.toString('base64'), to }
	);
	return { ...out, data: Buffer.from(out.data, 'base64') };
}
