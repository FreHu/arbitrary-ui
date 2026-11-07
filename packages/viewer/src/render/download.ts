/** Characters a file name can't hold on Windows, macOS or Linux. */
const UNSAFE_NAME = /[\\/:*?"<>|]+/g;

/** Saves text as a file the browser downloads, named `name` with unsafe characters replaced. */
export function downloadText(name: string, text: string, type: string) {
	const url = URL.createObjectURL(new Blob([text], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = name.replace(UNSAFE_NAME, '_');
	a.click();
	URL.revokeObjectURL(url);
}
