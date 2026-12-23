/**
 * Says why a file can't be read, in the reader's words: a FileType.document throws it where a
 * library's own message ("Invalid typed array length: 28") would tell the reader nothing. `why`
 * is the `error` of the document the file opens as instead (readFile); `detail` keeps the
 * library's message, for whoever reports it.
 */
export class UnreadableFile extends Error {
	readonly why: string;
	readonly detail?: string;

	constructor(why: string, detail?: string) {
		super(detail ? `${why} (${detail})` : why);
		this.name = 'UnreadableFile';
		this.why = why;
		this.detail = detail;
	}
}

/** Says in whole sentences why what the reader started did nothing: shown as it is. */
export class Refusal extends Error {}

/** Says a file is larger than the host reads; `limit` is that size as the reader is told it (`32 MiB`). */
export class OverReadLimit extends Error {
	readonly limit: string;

	constructor(message: string, limit: string) {
		super(message);
		this.name = 'OverReadLimit';
		this.limit = limit;
	}
}
