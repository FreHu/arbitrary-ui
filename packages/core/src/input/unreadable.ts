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
