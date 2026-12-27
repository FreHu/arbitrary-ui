// Names files shown together so that each is one of a kind. The names head the files' columns, and a host that
// reads files for the page (a picture) finds them by these.
import { numberRepeats } from './formats/csv';
import { baseName, extensionStart } from '../input/file-name';

/** Holds what a file is named by. */
export interface NamedByPath {
	/** Holds its whole path, `/`-separated: from a folder, or whole (`/c:/data/a.json`). */
	path: string;
	/** Names the machine it is on, where its address does: a share's server. */
	authority?: string;
	/** Says which version of a file it is, where its address does: `Last commit`. */
	version?: string;
}

/** Writes `mark` in brackets before a name's extension: `logo (Last commit).png`. */
const marked = (name: string, mark: string | number) => {
	const at = extensionStart(name);
	return `${name.slice(0, at)} (${mark})${name.slice(at)}`;
};

/** Lists what each of `files` is a version of; undefined where the versions don't tell them apart. */
function versionsOf(files: readonly NamedByPath[]): string[] | undefined {
	const versions = files.flatMap((f) => f.version ?? []);
	return new Set(versions).size === files.length ? versions : undefined;
}

/** Lists the steps of a file's path, its machine first; a Windows drive goes without its colon. */
const stepsOf = ({ path, authority }: NamedByPath) =>
	[authority, ...path.split('/')].flatMap((s) =>
		s ? [s.replace(/^([a-z]):$/i, '$1')] : []
	);

/** Gives the shortest end of each path that no other of them ends in; the whole path where one does. */
function shortestEnds(paths: readonly string[][]): string[] {
	const whole = paths.map((p) => p.join('/'));
	const apart = [...new Map(paths.map((p, i) => [whole[i], p])).values()];
	const ends = [...whole];
	let left = paths.map((_, i) => i);
	for (let n = 1; left.length; n++) {
		const endOf = (p: string[]) => p.slice(-n).join('/');
		const having = Map.groupBy(apart, endOf);
		left = left.filter((i) => {
			if (n >= paths[i].length) return false;
			const end = endOf(paths[i]);
			if (having.get(end)!.length > 1) return true;
			ends[i] = end;
			return false;
		});
	}
	return ends;
}

/** Puts names made for the files at `places` where theirs are. */
function withNames(
	names: readonly string[],
	places: readonly number[],
	made: readonly string[]
): string[] {
	const out = [...names];
	places.forEach((i, k) => (out[i] = made[k]));
	return out;
}

/** Lists the places of the files of one name, for each name several have. */
const repeated = (names: readonly string[]) =>
	[...Map.groupBy(names.keys(), (i) => names[i]).values()].filter(
		(places) => places.length > 1
	);

/**
 * Names files by their names, those of one name told apart: a file and its old version by the version
 * (`logo (Last commit).png`), files of several folders by the shortest end of their paths that does it
 * (`staging/config.json`), and what neither tells apart by a number (`logo (2).png`).
 */
export function distinctNames(files: readonly NamedByPath[]): string[] {
	let names = files.map((f) => baseName(f.path));
	const byVersion = () => {
		for (const places of repeated(names)) {
			const versions = versionsOf(places.map((i) => files[i]));
			if (versions)
				names = withNames(
					names,
					places,
					versions.map((v, k) => marked(names[places[k]], v))
				);
		}
	};
	byVersion();
	for (const places of repeated(names)) {
		const ends = shortestEnds(places.map((i) => stepsOf(files[i])));
		names = withNames(names, places, ends);
	}
	byVersion();
	return numberRepeats(names, marked);
}
