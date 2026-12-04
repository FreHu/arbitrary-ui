// Declares the parts of the File System Access API that only Chromium ships, which TypeScript's DOM
// types leave out: the pickers, asking for permission again on a remembered handle, and the files
// the system opens with the installed app (the File Handling API's launch queue).

/** Holds what a launch of the installed app brings: the files the system opened with it. */
interface LaunchParams {
	readonly files: readonly FileSystemHandle[];
}

interface LaunchQueue {
	/** Takes each launch, the one that opened the page and each later one sent to it. */
	setConsumer(consumer: (params: LaunchParams) => void): void;
}

interface FilePickerAcceptType {
	description?: string;
	accept: Record<string, string[]>;
}

interface FileSystemHandlePermissionDescriptor {
	mode?: 'read' | 'readwrite';
}

interface FileSystemHandle {
	queryPermission(
		d?: FileSystemHandlePermissionDescriptor
	): Promise<PermissionState>;
	requestPermission(
		d?: FileSystemHandlePermissionDescriptor
	): Promise<PermissionState>;
	/** Renames in place, or moves into `dir`; the handle then points at the new place. */
	move?(name: string): Promise<void>;
	move?(dir: FileSystemDirectoryHandle, name?: string): Promise<void>;
	/** Deletes the file or folder, where the browser can without the folder that holds it. */
	remove?(o?: { recursive?: boolean }): Promise<void>;
}

interface DataTransferItem {
	/** Gets what was dropped, as a handle: a folder too, which `getAsFile` can't give. */
	getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}

interface Window {
	/** Hands over files opened with the installed app from the system; absent where it can't be. */
	launchQueue?: LaunchQueue;
	showOpenFilePicker(o?: {
		/** Names the picker, so the browser opens it where the last one of that name was left. */
		id?: string;
		multiple?: boolean;
		types?: FilePickerAcceptType[];
		startIn?: FileSystemHandle | 'documents' | 'downloads' | 'desktop';
	}): Promise<FileSystemFileHandle[]>;
	showDirectoryPicker(o?: {
		/** Names the picker, so the browser opens it where the last one of that name was left. */
		id?: string;
		mode?: 'read' | 'readwrite';
		startIn?: FileSystemHandle | 'documents' | 'downloads' | 'desktop';
	}): Promise<FileSystemDirectoryHandle>;
	showSaveFilePicker(o?: {
		/** Names the picker, so the browser opens it where the last one of that name was left. */
		id?: string;
		suggestedName?: string;
		types?: FilePickerAcceptType[];
		startIn?: FileSystemHandle | 'documents' | 'downloads' | 'desktop';
	}): Promise<FileSystemFileHandle>;
}
