// Names what the page and `arbitrary-ui mcp` say to each other through the chat app: tools, addresses, answers.
import { bytesToBase64 } from '@arbitrary-ui/core/infer/formats/base64';
import type { Waiting } from '@arbitrary-ui/core/infer/waiting-renames';
import type { LinkShut } from '@arbitrary-ui/core/input/follow-link';
import type { Beside, FolderAui } from '@arbitrary-ui/core/input/read-beside';

/** Names the page, as the tool that shows a file does. */
export const PAGE_URI = 'ui://arbitrary-ui/file.html';
/** Names the tools only the page may call. */
export const READ_TOOL = 'read_shown_file';
export const WRITE_TOOL = 'save_shown_file';
/** Names what of a tool's answer holds a small file, for the page alone. */
export const WITH_ANSWER = 'arbitrary-ui/file';

/** Says which part of the file a view shows to read: of the version `of`, or none where it is still `have`. */
export interface PartAsked {
	view: string;
	part: number;
	of?: string;
	have?: string;
	/** Asks for all of it at once, in place of its first part. */
	whole?: boolean;
}

/** Builds the address of a part, `-` for what is left out: a page may read a resource unasked, where the host serves it. */
export const partUri = ({ view, part, of = '-', have = '-' }: PartAsked) =>
	`ui://arbitrary-ui/view/${view}/${part}/${of}/${have}`;
/** Says which part to read of a file the document names, by its path as written there. */
export interface FilePartAsked {
	view: string;
	file: string;
	part: number;
	of?: string;
}

/** Writes a path for an address, as base64url: it may hold any character. */
const inUri = (path: string) =>
	bytesToBase64(new TextEncoder().encode(path))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');

/** Builds the address of a part of a named file. */
export const filePartUri = ({ view, file, part, of = '-' }: FilePartAsked) =>
	`ui://arbitrary-ui/beside/${view}/${inUri(file)}/${part}/${of}`;
export const FILE_PART_URI =
	'ui://arbitrary-ui/beside/{view}/{file}/{part}/{of}';

/** Holds a part of a named file; `missing` where there is none the document may show. */
export type FilePart =
	| { version: string; parts: number; chunk: string }
	| { refused: Refusal | 'missing' | 'tooLarge' };

/** Builds the address that opens the file a link in the document leads to, by the link as written there. */
export const linkUri = (view: string, href: string) =>
	`ui://arbitrary-ui/link/${view}/${inUri(href)}`;
export const LINK_URI = 'ui://arbitrary-ui/link/{view}/{href}';

/** Holds the view a link opened and the first part of its file, or says why it opened none. */
export type Linked =
	| { view: string; first: FirstPart }
	| LinkShut
	| { refused: Refusal | 'tooLarge' };

/** Holds several named files whole, by their paths as asked for, and what is beside each that says how it shows. */
export interface NamedFilesAnswer {
	files: Record<string, FilePart>;
}

export const PART_URI = 'ui://arbitrary-ui/view/{view}/{part}/{of}/{have}';

/** Holds the first part of a file: what it is, what lies beside it, and how many parts its bytes come in, gzipped, as base64. */
export interface FirstPart {
	name: string;
	path: string;
	/** Names this version of the file: a save names the one it was made on. */
	version: string;
	/** Tells whether it is text that can be written back as it was. */
	writes: boolean;
	beside: Beside & { folderAui: FolderAui[] };
	parts: number;
	chunk: string;
}

/**
 * Says why the server gives no part or takes no edits, for the page to word:
 * - `closed`: it knows no such view;
 * - `changed`: the file changed while its parts were read;
 * - `unreadable`: the file can't be read (moved, locked).
 */
export type Refusal = 'closed' | 'changed' | 'unreadable';

export type PartAnswer =
	| FirstPart
	| { chunk: string; parts?: undefined }
	| { same: true; parts?: undefined }
	| { refused: Refusal };

/** Holds one change to the file's text. `line` counts from 1, for a person to find it. */
export interface Edit {
	line: number;
	was: string;
	now: string;
	start: number;
	end: number;
}

/** Holds a save. What a chat app asks the reader to allow shows these in order, so the file and the changes come first. */
export interface Save {
	file: string;
	/** Says in words all that is written, in the file and in its aui file (described.ts). */
	changes: string;
	edits: Edit[];
	/** Lists the columns and blocks the edits rename, for the server to follow in the file's own aui file. */
	renames: readonly Waiting[];
	of: string;
	view: string;
}

/** Says what became of a save. Where `written` is false, neither the file nor its aui file is. */
export type SaveAnswer =
	/** Gives the aui file's text where the save changed it. */
	| { written: true; version: string; auiText?: string }
	/** The file is another version by now. */
	| { written: false; aui?: undefined; cannot?: undefined }
	/** The aui file is another by now, and what was allowed no longer says what the renames change in it. */
	| { written: false; aui: { text?: string }; cannot?: undefined }
	/** Names the one of the two files that can't be written. */
	| { written: false; aui?: undefined; cannot: string }
	| { refused: Refusal };
