/** Matches the characters a file name can't hold on Windows, macOS or Linux. */
const UNSAFE_NAME = /[\\/:*?"<>|]+/g;

/** Saves text or bytes as a file the browser downloads, named `name` with unsafe characters replaced. */
export function downloadFile(name: string, data: BlobPart, type: string) {
	const url = URL.createObjectURL(new Blob([data], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name.replace(UNSAFE_NAME, '_');
	a.click();
	URL.revokeObjectURL(url);
}

/** Saves CSV as a file; the byte-order mark makes Excel read UTF-8 instead of guessing a legacy code page. */
export const downloadCsvFile = (name: string, csv: string) =>
	downloadFile(name, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
