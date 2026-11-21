// Declares the parts of the File System Access API that only Chromium ships, which TypeScript's DOM
// types leave out: the pickers, and asking for permission again on a remembered handle.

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
}

interface DataTransferItem {
	/** Gets what was dropped, as a handle: a folder too, which `getAsFile` can't give. */
	getAsFileSystemHandle?(): Promise<FileSystemHandle | null>;
}

interface Window {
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
		suggestedName?: string;
		types?: FilePickerAcceptType[];
		startIn?: FileSystemHandle | 'documents' | 'downloads' | 'desktop';
	}): Promise<FileSystemFileHandle>;
}
