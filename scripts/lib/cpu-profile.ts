import type { CDPSession } from 'playwright';

/** Describes a node of a DevTools CPU profile (`Profiler.stop`). */
export interface ProfileNode {
	id: number;
	callFrame: { functionName: string; url: string; lineNumber: number };
	children?: number[];
}

/** Describes a DevTools CPU profile: its call tree, and the node each sample was taken in. */
export interface CpuProfile {
	nodes: ProfileNode[];
	samples: number[];
	timeDeltas: number[];
}

/** Formats a profile node as a line of a report: `name  file.js:12`. */
export function frameLabel(n: ProfileNode): string {
	const f = n.callFrame;
	const file = f.url.split('/').pop()?.split('?')[0] ?? '';
	return `${f.functionName || '(anonymous)'}  ${file}:${f.lineNumber + 1}`;
}

/** Starts a CPU profile of the page, sampling every `intervalUs` microseconds. */
export async function startProfile(cdp: CDPSession, intervalUs: number) {
	await cdp.send('Profiler.enable');
	await cdp.send('Profiler.setSamplingInterval', { interval: intervalUs });
	await cdp.send('Profiler.start');
}

/** Ends the profile `startProfile` began and returns it. */
export async function stopProfile(cdp: CDPSession): Promise<CpuProfile> {
	const { profile } = (await cdp.send('Profiler.stop')) as {
		profile: CpuProfile;
	};
	return profile;
}

/** Maps each node of the call tree to the node that called it. */
export function parentsOf(profile: CpuProfile): Map<number, number> {
	const parent = new Map<number, number>();
	for (const n of profile.nodes)
		for (const c of n.children ?? []) parent.set(c, n.id);
	return parent;
}

/** Sums the time in ms each function spent running itself, callees left out, by `frameLabel`. */
export function selfTimes(profile: CpuProfile): Map<string, number> {
	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const self = new Map<string, number>();
	profile.samples.forEach((id, i) => {
		const label = frameLabel(byId.get(id)!);
		self.set(label, (self.get(label) ?? 0) + profile.timeDeltas[i] / 1000);
	});
	return self;
}

/** Sums the time in ms each function was on the stack, callees included, by `frameLabel`: once per sample, however deep it recurses. */
export function totalTimes(profile: CpuProfile): Map<string, number> {
	const byId = new Map(profile.nodes.map((n) => [n.id, n]));
	const parent = parentsOf(profile);
	const total = new Map<string, number>();
	profile.samples.forEach((id, i) => {
		const dt = profile.timeDeltas[i] / 1000;
		const seen = new Set<string>();
		for (let n: number | undefined = id; n !== undefined; n = parent.get(n)) {
			const label = frameLabel(byId.get(n)!);
			if (seen.has(label)) continue;
			seen.add(label);
			total.set(label, (total.get(label) ?? 0) + dt);
		}
	});
	return total;
}
