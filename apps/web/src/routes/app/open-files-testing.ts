/** Opens `files` in the app page with Open files…, picked together. */
export function openFiles(files: Record<string, string>) {
	const input = document.querySelector<HTMLInputElement>('input.file-input')!;
	const list = new DataTransfer();
	for (const [name, text] of Object.entries(files))
		list.items.add(new File([text], name, { type: 'application/json' }));
	input.files = list.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}
