// Where the path of a file the document shows (an image, a sound, an embed) leads, as the Host answers it.
export type ResolvedFile =
	| {
			kind: 'file';
			/** Workspace-relative when the file is inside the Session's workspace, else absolute. */
			path: string;
			absolutePath: string;
			version: string;
	  }
	| {
			kind: 'missing';
			path: string;
			absolutePath: string;
	  }
	| {
			kind: 'folder';
			path: string;
			absolutePath: string;
	  }
	| { kind: 'outside' }
	| { kind: 'several'; paths: string[] }
	| { kind: 'notPath' };
