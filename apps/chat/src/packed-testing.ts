/** Packs a text as the server packs a file. */
export async function packed(text: string) {
	const stream = new Blob([text])
		.stream()
		.pipeThrough(new CompressionStream('gzip'));
	return new Uint8Array(await new Response(stream).arrayBuffer()).toBase64();
}
