// Says which build `--version` prints: a release as its version, any other build with its commit.

/** Describes the checkout a build was made from, as git reports it; null fields where git couldn't say. */
export interface Checkout {
	/** Holds the tag on the commit built, if any (`v0.5.0`). */
	tag: string | null;
	/** Holds the commit built, abbreviated. */
	commit: string | null;
	/** Says whether tracked files differ from that commit. */
	dirty: boolean;
}

/**
 * Stamps a version with the build's commit unless the build is that version's release: `0.5.0`
 * built at a clean `v0.5.0`, else `0.5.0+07be39d` or `0.5.0+07be39d-dirty`. Without git (a build
 * from the package's own files) the version stays as it is.
 */
export function buildVersion(version: string, at: Checkout): string {
	if (!at.commit) return version;
	if (at.tag === `v${version}` && !at.dirty) return version;
	return `${version}+${at.commit}${at.dirty ? '-dirty' : ''}`;
}
