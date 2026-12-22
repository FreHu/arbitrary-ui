// Runs a CLI command against a data file path, or `-` to read the data from stdin into a fresh
// empty temp folder so every reader (text, CSV, Parquet, Excel, UTF-16…) handles bytes cleanly
// with no sidecars pulled from the caller's working directory.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface StdinFlags {
	options?: string;
	schema?: string;
	css?: string;
}

/**
 * Calls `fn` with a resolved file path for `arg`, or a temp file holding stdin's bytes when `arg`
 * is `-`. Refuses a second `-` across `--options`, `--schema` or `--css`.
 */
export async function withInput<T>(
	command: string,
	arg: string,
	flags: StdinFlags,
	fn: (path: string) => Promise<T>,
	readStdin: () => Buffer = () => readFileSync(0)
): Promise<T> {
	if (arg !== '-') return fn(resolve(arg));
	if (flags.options === '-' || flags.schema === '-' || flags.css === '-')
		throw new Error(`${command}: only one input can come from stdin (-).`);
	const dir = mkdtempSync(join(tmpdir(), 'arbitrary-ui-stdin-'));
	const file = join(dir, 'stdin');
	try {
		writeFileSync(file, readStdin());
		return await fn(file);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
