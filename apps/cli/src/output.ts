// Writes what a command gives: to stdout for a pipe, or to a file, whose path stdout then says.
import { closeSync, openSync, writeSync } from 'node:fs';
import { resolve } from 'node:path';
import { isSameFile, nameOf, type DataInput } from './data-input';
import { endTimeLimit } from './time-limit';

/**
 * Writes `text` to the file `out` names, saying where it went; without one, or with `-`, to stdout.
 * Returns the path written, if any. A page's parts are written one by one: the files it carries can be more
 * text than one string holds. Refuses a file the data is in.
 */
export function emit(
	text: string | Iterable<string>,
	out: string | undefined,
	...inputs: readonly DataInput[]
): string | undefined {
	const parts = typeof text === 'string' ? [text] : text;
	if (!out || out === '-') {
		// Whoever reads a pipe may take their time.
		endTimeLimit();
		for (const part of parts) process.stdout.write(part);
		return undefined;
	}
	const path = resolve(out);
	const over = inputs.find((i) => typeof i === 'string' && isSameFile(path, i));
	if (over)
		throw new Error(
			`-o ${out}: that is the data file, ${nameOf(over)}. Give another name.`
		);
	endTimeLimit();
	const fd = openSync(path, 'w');
	try {
		for (const part of parts) writeSync(fd, part);
	} finally {
		closeSync(fd);
	}
	console.log(path);
	return path;
}

/** Ends the command quietly once whoever reads stdout stops before the end (`| head -1`): that is no error. */
export function endWithReader(): void {
	process.stdout.on('error', (e: NodeJS.ErrnoException) => {
		if (e.code !== 'EPIPE' && e.code !== 'EOF') throw e;
		process.exit();
	});
}
