import { bytesToBase64 } from '@arbitrary-ui/core/infer/formats/base64';

/** Packs a text as the server packs a file. */
export async function packed(text: string) {
	const stream = new Blob([text])
		.stream()
		.pipeThrough(new CompressionStream('gzip'));
	return bytesToBase64(
		new Uint8Array(await new Response(stream).arrayBuffer())
	);
}
