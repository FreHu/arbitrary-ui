// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- the declaration is no module to import: this brings it into every program that reads codecs.ts
/// <reference path="./hyparquet-compressors.d.ts" />
// Decompresses Parquet's codecs other than Snappy, which hyparquet does itself in JavaScript.
//
// Each comes from its own file of hyparquet-compressors, never its index: the index also loads
// its list of compressors, which compiles a WebAssembly Snappy as soon as it is imported, and every
// host's security policy refuses to compile WebAssembly.
import type { Compressors } from 'hyparquet';
import { decompress as zstd } from 'fzstd';
import { decompressBrotli } from 'hyparquet-compressors/src/brotli.js';
import { gunzip } from 'hyparquet-compressors/src/gzip.js';
import {
	decompressLz4,
	decompressLz4Raw
} from 'hyparquet-compressors/src/lz4.js';

/** Holds a decompressor for each codec hyparquet doesn't read on its own. */
export const codecs: Compressors = {
	GZIP: (input, length) => gunzip(input, new Uint8Array(length)),
	BROTLI: decompressBrotli,
	ZSTD: (input) => zstd(input),
	LZ4: decompressLz4,
	LZ4_RAW: decompressLz4Raw
};
