// Leaves modules out of a build that imports them and never reaches them.
import type { Plugin } from 'vite';

/** Names a module a build goes without, and why nothing in it asks for it. */
export interface LeftOut {
	/** Matches the module's file, its path written with `/`. */
	file: RegExp;
	/** Says why the build's page never gets to it. */
	why: string;
}

/**
 * Puts a module that throws in the place of each of `entries`, and drops what only those bring in. A page
 * that reaches one after all says so in its error. Fails the build when an entry matches no import: the
 * module moved or is gone, and what it kept out would come back unseen.
 */
export function leftOut(entries: readonly LeftOut[]): Plugin {
	// Kept across a watch build's rounds, which don't resolve an unchanged file's imports again.
	const met = new Set<LeftOut>();
	return {
		name: 'left-out',
		enforce: 'pre',
		async resolveId(source, importer, options) {
			if (!importer) return undefined;
			const found = await this.resolve(source, importer, {
				...options,
				skipSelf: true
			});
			const path = found?.id.replaceAll('\\', '/').split('?')[0];
			const entry = path && entries.find((e) => e.file.test(path));
			if (!entry) return found;
			met.add(entry);
			return `\0left-out:${path.split(/\/(?:node_modules|src)\//).at(-1)}`;
		},
		load: (id) =>
			id.startsWith('\0left-out:')
				? `throw new Error(${JSON.stringify(`${id.slice(10)} is left out of this build`)});`
				: undefined,
		buildEnd(error) {
			const gone = entries.filter((e) => !met.has(e));
			if (!error && gone.length)
				this.error(
					`Nothing imports what this build leaves out: ${gone.map((e) => String(e.file)).join(', ')}. Name where it is now, or drop the entry.`
				);
		}
	};
}
