// Where a path written in the data leads, as the Host answers it.
export type ResolvedFile =
	| {
			kind: 'file';
			/** Workspace-relative when the file is inside the Session's workspace, else absolute. */
			path: string;
			absolutePath: string;
			version: string;
			fragment?: string;
	  }
	| {
			kind: 'missing';
			path: string;
			absolutePath: string;
			fragment?: string;
	  }
	| {
			kind: 'folder';
			path: string;
			absolutePath: string;
			fragment?: string;
	  }
	| { kind: 'outside' }
	| { kind: 'several'; paths: string[] }
	| { kind: 'notPath' };
