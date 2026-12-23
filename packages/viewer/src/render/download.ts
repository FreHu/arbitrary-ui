import { inBackground } from './in-background';

/**
 * Says what became of a file handed to the page's saver: `saved`; `cancelled`, the reader closed the save
 * dialog; `failed`, which the host has said; `requested`, handed to the browser, which doesn't tell.
 */
export type Saved = 'saved' | 'cancelled' | 'failed' | 'requested';

/** Saves `data` as a file, `name` proposing its name, where the page's host saves files. */
export type Saver = (name: string, data: Blob) => Promise<Saved>;

/** Has the browser download the file. */
const browserDownload: Saver = (name, data) => {
	const url = URL.createObjectURL(data);
	const a = document.createElement('a');
	a.href = url;
	a.download = name;
	a.click();
	URL.revokeObjectURL(url);
	return Promise.resolve('requested');
};

let saver: Saver | undefined = browserDownload;

/**
 * Has every download of the page go through `save`: a host with a save dialog of its own (VS Code).
 * Undefined, for a host that can't save: the viewer then offers no download. Returns what puts the saver
 * before it back.
 */
export function useSaver(save: Saver | undefined): () => void {
	const before = saver;
	saver = save;
	return () => {
		saver = before;
	};
}

/** Tells whether the page's host can save a file, so a download is worth offering. */
export const canSave = () => saver !== undefined;

/** Matches the characters a file name can't hold on Windows, macOS or Linux. */
const UNSAFE_NAME = /[\\/:*?"<>|]+/g;

/** Makes a file name of a title, the characters none can hold replaced. */
export const fileNameOf = (title: string) => title.replace(UNSAFE_NAME, '_');

/** Saves `data` as a file named `name`, unsafe characters replaced, and says what became of it. */
export const saveFile = (name: string, data: Blob): Promise<Saved> =>
	saver
		? saver(fileNameOf(name), data)
		: Promise.reject(new Error("This page can't save files"));

/** Saves text or bytes as a file (saveFile), for a button nobody waits on. */
export const downloadFile = (name: string, data: BlobPart, type: string) =>
	inBackground(saveFile(name, new Blob([data], { type })));

/** Saves CSV as a file; the byte-order mark makes Excel read UTF-8 instead of guessing a legacy code page. */
export const downloadCsvFile = (name: string, csv: string) =>
	downloadFile(name, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
