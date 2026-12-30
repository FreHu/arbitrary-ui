// Names what the page and `arbitrary-ui mcp` say to each other through the chat app: tools, addresses, answers.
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
}

/** Builds the address of a part, `-` for what is left out: a page may read a resource unasked, where the host serves it. */
export const partUri = ({ view, part, of = '-', have = '-' }: PartAsked) =>
	`ui://arbitrary-ui/view/${view}/${part}/${of}/${have}`;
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
	/** Says the edits in words (described.ts). */
	changes: string;
	edits: Edit[];
	of: string;
	view: string;
}

/** Says what became of a save; `written` is false where the file is another version by now. */
export type SaveAnswer =
	| { written: true; version: string }
	| { written: false }
	| { refused: Refusal };
