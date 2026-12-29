// Holds where a command's data comes from: a file, or bytes piped to stdin (`-`). Piped data stays in
// memory, never in a file of its own, and nothing is read beside it: it has no folder.
import { readFileSync, statSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { untimed } from './time-limit';

/** Holds data read from stdin, and the name that says what it is. */
export class PipedData {
	readonly name: string;
	readonly bytes: Buffer;
	/** Collects what the readers found that the command should say of it. */
	readonly notes: string[] = [];
	constructor(name: string, bytes: Buffer) {
		this.name = name;
		this.bytes = bytes;
	}

	/** Notes text that was read as nothing but text, where no name said what it is. */
	readAs(value: unknown, text: string) {
		// A JSON text ("abc") is one value too, and read as what it is.
		const plain =
			typeof value === 'string' && !text.trimStart().startsWith('"');
		if (plain && !/\.[^.]+$/.test(this.name))
			this.notes.push(
				'stdin was read as plain text. If it is YAML, Markdown or another format known by its file name, say so: --stdin-name orders.yaml.'
			);
	}
}

/** Names a command's data: a file's path, or what was piped in. */
export type DataInput = string | PipedData;

export const nameOf = (input: DataInput) =>
	input instanceof PipedData ? input.name : basename(input);

export const bytesOf = (input: DataInput): Buffer =>
	input instanceof PipedData ? input.bytes : readFileSync(input);

/** Gives the folder the data is in; piped data has none. */
export const folderOfInput = (input: DataInput): string | undefined =>
	input instanceof PipedData ? undefined : dirname(resolve(input));

/** Gives when the data was last written; piped data, now. */
export const modifiedAt = (input: DataInput): number =>
	input instanceof PipedData ? Date.now() : statSync(input).mtimeMs;

export interface InputFlags {
	options?: string;
	schema?: string;
	css?: string;
	'stdin-name'?: string;
}

/**
 * Resolves the data file a command was given, or reads stdin when it is `-`. Refuses empty data, which a
 * command that failed further up the pipe leaves, and a second `-` in --options, --schema or --css.
 */
export function dataInput(
	command: string,
	arg: string,
	flags: InputFlags,
	readStdin: () => Buffer = () => untimed(() => readFileSync(0))
): DataInput {
	const named = flags['stdin-name'];
	if (arg !== '-') {
		if (named !== undefined)
			throw new Error(
				`--stdin-name names data read from stdin: give - as the data file.`
			);
		return resolve(arg);
	}
	if (flags.options === '-' || flags.schema === '-' || flags.css === '-')
		throw new Error(`${command}: only one input can come from stdin (-).`);
	const name = named === undefined ? 'stdin' : basename(named.trim());
	if (!name) throw new Error('--stdin-name: a file name, such as orders.yaml.');
	const bytes = readStdin();
	if (!bytes.length || (bytes.length < 1024 && !bytes.toString('utf8').trim()))
		throw new Error(
			`${command}: stdin is empty. The command before it in the pipe may have failed.`
		);
	return new PipedData(name, bytes);
}

/** Tells whether two paths are one file on disk, however they are written: another letter case, a link. */
export function isSameFile(a: string, b: string): boolean {
	const [x, y] = [a, b].map((p) =>
		statSync(p, { bigint: true, throwIfNoEntry: false })
	);
	return !!x && !!y && x.dev === y.dev && x.ino === y.ino;
}
