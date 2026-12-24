/** Holds what a check found, and writes the run's summary. */
export type Result = {
	name: string;
	/** 'not tried' is a check that couldn't be made, for the reason in `note`. */
	outcome: 'passed' | 'failed' | 'not tried';
	note?: string;
};

/** Lists what no simulator run tells, so nobody reads a green run as "works on iPhones". */
export const NOT_TRIED: Result[] = [
	['Speed', "the simulator runs on the Mac's processor"],
	[
		'Open files… through the iPhone’s own file picker',
		'the files are handed to the page by script'
	],
	['Add to Home Screen, and the app offline', 'not automated here'],
	[
		'A page that arrives in Mail, Messages or a chat app',
		'the simulator has no accounts'
	]
].map(([name, note]) => ({ name, outcome: 'not tried', note }));

const cell = (s: string) =>
	s
		.replaceAll('|', '\\|')
		.replace(/\s*\n\s*/g, ' ')
		.slice(0, 400);

/** Writes the results as markdown, failures first, under a line that counts them. */
export function summary(title: string, results: Result[]): string {
	const outcomes = ['failed', 'not tried', 'passed'] as const;
	const of = (o: Result['outcome']) => results.filter((r) => r.outcome === o);
	return [
		`# ${title}`,
		'',
		outcomes.map((o) => `${of(o).length} ${o}`).join(', '),
		'',
		'| Outcome | Check | Note |',
		'| --- | --- | --- |',
		...outcomes.flatMap((o) =>
			of(o).map((r) => `| ${o} | ${cell(r.name)} | ${cell(r.note ?? '')} |`)
		),
		''
	].join('\n');
}
