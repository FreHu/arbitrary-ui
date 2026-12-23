/**
 * The plugin index DeepSeek Harness reads: one JSON file that lists `dsh-arbitrary-ui` and its versions,
 * for a reader who adds its address under Discover (docs/dsh.md). The site serves it. Harness rejects
 * the whole file when one rule of its format is broken; `dsh-index.spec.ts` checks the ones ours can break.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Names the index, which the site serves at https://ui.arbitrary.one/dsh/index.json. */
export const DSH_INDEX = 'apps/web/static/dsh/index.json';

/** Describes one version on npm. */
interface DshVersion {
	version: string;
	/** Holds when it was published, in Unix seconds. */
	publishTimestamp: number;
	source: { type: 'npm' };
	/** Holds the Harness versions that release runs on, as its own manifest said. */
	engines: { dsh: string };
}

export interface DshIndex {
	format: 1;
	title: string;
	plugins: {
		name: string;
		title: string;
		description: string;
		icon: string;
		author: string;
		homepage: string;
		repository: { url: string; directory: string };
		versions: DshVersion[];
	}[];
}

/** Holds what the index takes from apps/dsh/package.json. */
interface DshManifest {
	name: string;
	version: string;
	description: string;
	homepage: string;
	repository: { url: string; directory: string };
	engines: { dsh: string };
}

/** Reads the index as committed under `root`. */
export const readDshIndex = (root: string) =>
	JSON.parse(readFileSync(join(root, DSH_INDEX), 'utf8')) as DshIndex;

/** Lists the versions an index holds. */
export const dshVersions = (index: DshIndex): DshVersion[] =>
	index.plugins[0].versions;

/**
 * Writes out the index from the plugin's manifest and icon under `root`: `earlier`'s versions, and the
 * manifest's own first, published at `now`. A version listed already keeps its time, so a release
 * stopped halfway and run again changes nothing.
 */
export function dshIndex(
	root: string,
	earlier: readonly DshVersion[],
	now: Date
): DshIndex {
	const manifest = JSON.parse(
		readFileSync(join(root, 'apps/dsh/package.json'), 'utf8')
	) as DshManifest;
	const icon = readFileSync(join(root, 'apps/dsh/icon.svg'), 'utf8')
		// A checkout on Windows may hold CRLF: the same icon either way.
		.replaceAll('\r\n', '\n');
	const { version } = manifest;
	const listed = earlier.some((v) => v.version === version);
	return {
		format: 1,
		title: 'Arbitrary UI',
		plugins: [
			{
				name: manifest.name,
				title: 'Arbitrary UI',
				description: manifest.description,
				icon: `data:image/svg+xml;base64,${Buffer.from(icon).toString('base64')}`,
				author: 'Frederik Hudak',
				homepage: manifest.homepage,
				repository: {
					// npm's form of the address, as the web page it is.
					url: manifest.repository.url
						.replace(/^git\+/, '')
						.replace(/\.git$/, ''),
					directory: manifest.repository.directory
				},
				versions: listed
					? [...earlier]
					: [
							{
								version,
								publishTimestamp: Math.floor(now.getTime() / 1000),
								source: { type: 'npm' },
								engines: { dsh: manifest.engines.dsh }
							},
							...earlier
						]
			}
		]
	};
}
