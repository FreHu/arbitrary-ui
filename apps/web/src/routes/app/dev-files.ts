/**
 * Dev only: reads the files the address names with `?devfile=<path>` (repeat it for several), paths
 * relative to the repo root, from the dev server's /__dev/file route (scripts/dev-files.ts). Lets a
 * browser an agent drives open a file without the file picker. Empty in a build, which has no route.
 */
export async function devFiles(search: string): Promise<File[]> {
	if (!import.meta.env.DEV) return [];
	const paths = new URLSearchParams(search).getAll('devfile');
	return Promise.all(
		paths.map(async (path) => {
			const r = await fetch(`/__dev/file?path=${encodeURIComponent(path)}`);
			if (!r.ok) throw new Error(`devfile ${path}: ${await r.text()}`);
			return new File([await r.blob()], path.split(/[/\\]/).pop()!);
		})
	);
}
