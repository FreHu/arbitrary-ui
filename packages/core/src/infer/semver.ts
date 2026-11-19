// Compares semantic versions (`1.4.2`, `v2.0.0-rc.1+build.5`), compared by semver's precedence rules.

const SEMVER =
	/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9a-z-]+(?:\.[0-9a-z-]+)*))?(?:\+[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/i;

export interface Semver {
	core: [number, number, number];
	pre: string[];
}

export function parseSemver(s: string): Semver | undefined {
	const m = SEMVER.exec(s);
	if (!m) return undefined;
	return {
		core: [Number(m[1]), Number(m[2]), Number(m[3])],
		pre: m[4]?.split('.') ?? []
	};
}

/** Matches one comparator of a range: `^1.2.3`, `~1.2`, `>=18`, `1.x`, `*`. */
const COMPARATOR =
	/^(?:[~^]|[<>]=?|=)?v?(?:\d+|[x*])(?:\.(?:\d+|[x*])){0,2}(?:-[0-9a-z.-]+)?(?:\+[0-9a-z.-]+)?$/i;

/**
 * Decides whether a string pins a package to a version or a range of them, as npm and composer
 * write it (`^1.2.3`, `>=1.2 <2`, `1.x || 2.x`, `1.0 - 2.0`, `*`, `latest`, `workspace:^`).
 */
export function isVersionSpec(s: string): boolean {
	const t = s.trim();
	if (t === 'latest' || /^workspace:/.test(t)) return true;
	if (!t || t.length > 60) return false;
	return t.split(/\s*\|\|\s*/).every((part) =>
		part
			.replace(/\s+-\s+/, ' ')
			.split(/\s+/)
			.every((c) => COMPARATOR.test(c))
	);
}

const isNumeric = (p: string) => /^\d+$/.test(p);

/**
 * Compares major, minor, patch as numbers; a pre-release before its release (`1.0.0-rc.1` < `1.0.0`);
 * pre-release parts numerically when numbers, which come before words. Build data doesn't count.
 */
export function compareSemver(a: Semver, b: Semver): number {
	for (let i = 0; i < 3; i++)
		if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i];
	if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length;
	for (let i = 0; i < Math.min(a.pre.length, b.pre.length); i++) {
		const x = a.pre[i];
		const y = b.pre[i];
		if (x === y) continue;
		if (isNumeric(x) && isNumeric(y)) return Number(x) - Number(y);
		if (isNumeric(x) !== isNumeric(y)) return isNumeric(x) ? -1 : 1;
		return x < y ? -1 : 1;
	}
	return a.pre.length - b.pre.length;
}
