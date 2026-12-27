/**
 * Runs `npm run check` and `npm run lint`: their steps run at once, each timed, then the total. A step's
 * own output shows only when it found something (an error, a warning, a file to format).
 *
 *   node scripts/check.ts types | lint
 *   node scripts/check.ts lint --fresh   # ESLint without its cache, as CI lints a tag
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import {
	appendRun,
	runContext,
	watchSleep,
	type RunKind
} from './lib/run-log.ts';

const root = join(import.meta.dirname, '..');
const bin = (path: string) => join(root, 'node_modules', path);
/**
 * Picks the TypeScript the type check runs on. 7 is about three times as fast; to see whether an error
 * is ours or its, set 6, which the lint runs on (docs/development.md, "Two TypeScripts").
 */
const TYPESCRIPT = 7 as 6 | 7;
const svelteCheck = [
	bin('svelte-check/bin/svelte-check'),
	// Its cache is in .svelte-kit, else node_modules. On 6 the cache reports false errors.
	...(TYPESCRIPT === 7 ? ['--tsgo', '--incremental'] : [])
];
const tsc =
	TYPESCRIPT === 7
		? // The flag lets it start Svelte's content mapper, which the tsconfigs name.
			[bin('@typescript/native/bin/tsc'), '--runExternalCode']
		: [bin('typescript/bin/tsc')];
const fresh = process.argv.includes('--fresh');
const sleptSince = watchSleep();

interface Step {
	name: string;
	args: string[];
	cwd?: string;
	/** Run first, on its own: what the other steps read. */
	before?: true;
	/** Shows its output only when it fails: a passing run's report is noise. */
	quietWhenPassing?: true;
	/** Reports what it found without failing the run: formatting doesn't change what ships. */
	warnOnly?: true;
	/** Says how to fix what it found, where its own output doesn't. */
	hint?: string;
}

/** Checks a package against a tsconfig of its own, as the editor reads it; tsc keeps what it checked for the next run. */
const tscStep = (dir: string): Step => ({
	name: dir,
	args: [
		...tsc,
		'--noEmit',
		'--incremental',
		'--tsBuildInfoFile',
		bin(`.cache/tsc/${TYPESCRIPT}-${dir.replaceAll('/', '-')}.tsbuildinfo`),
		'-p',
		`${dir}/tsconfig.json`
	]
});
const svelteStep = (dir: string): Step => ({
	name: dir,
	args: [...svelteCheck, '--tsconfig', `${dir}/tsconfig.json`]
});
/** Checks a package whose plain TypeScript imports components: tsc reads those on 7 alone. */
const mixedStep = TYPESCRIPT === 7 ? tscStep : svelteStep;

const STEPS: Record<string, Step[]> = {
	types: [
		{
			name: 'svelte-kit sync',
			args: [bin('@sveltejs/kit/svelte-kit.js'), 'sync'],
			cwd: join(root, 'apps/web'),
			before: true
		},
		// Everything, as the web app's tsconfig reaches it.
		{
			name: 'apps/web',
			args: [
				...svelteCheck,
				'--workspace',
				'../..',
				'--tsconfig',
				'apps/web/tsconfig.json'
			],
			cwd: join(root, 'apps/web')
		},
		// The packages, without Node's types, in one program, so the code they share is checked once.
		{
			name: 'packages + apps/element',
			args: [...svelteCheck, '--tsconfig', 'tsconfig.browser.json']
		},
		...['apps/vscode', 'apps/orca', 'apps/dsh', 'apps/cli'].map(svelteStep),
		// Its components are in apps/web's program; this covers the plain scripts in public/.
		mixedStep('apps/chrome'),
		// The scripts, the repository's checks and the tools' configs.
		mixedStep('.'),
		...[
			'packages/core',
			'packages/examples',
			'packages/node',
			'apps/web/src/service-worker'
		].map(tscStep)
	],
	lint: [
		{
			name: 'prettier',
			args: [
				bin('prettier/bin/prettier.cjs'),
				'--check',
				'--cache',
				// Shared with `npm run format`. Prettier deletes the cache at its default place whenever it runs
				// without --cache, as on one file by hand.
				'--cache-location',
				'node_modules/.cache/prettier-repo',
				'.'
			],
			warnOnly: true,
			hint: '`npm run format` fixes it.'
		},
		{
			name: 'eslint',
			args: [
				bin('eslint/bin/eslint.js'),
				// The cache keeps a file's verdict until the file changes, though a type it reads may have
				// changed since: --fresh lints from scratch, as CI does on a tag.
				...(fresh
					? []
					: [
							'--cache',
							'--cache-strategy',
							'content',
							'--cache-location',
							'node_modules/.cache/eslint/'
						]),
				'.'
			]
		},
		// Copied code: fails on a clone .jscpd-baseline.json doesn't list (config in .jscpd.json).
		{
			name: 'jscpd',
			args: [bin('jscpd/run-jscpd.js')],
			quietWhenPassing: true,
			hint: 'Move the copied block into one shared function; don\'t list it in the baseline (docs/development.md, "Two checks that fail on more than your change").'
		}
	]
};

interface Result {
	step: Step;
	code: number;
	ms: number;
	output: string;
}

function run(step: Step): Promise<Result> {
	const start = performance.now();
	return new Promise((resolve) => {
		const child = spawn(process.execPath, step.args, {
			cwd: step.cwd ?? root,
			env: { ...process.env, FORCE_COLOR: '0' }
		});
		let output = '';
		child.stdout.on('data', (d) => (output += d));
		child.stderr.on('data', (d) => (output += d));
		child.on('close', (code) =>
			resolve({
				step,
				code: code ?? 1,
				ms: performance.now() - start,
				output
			})
		);
	});
}

/** svelte-check's machine output says START and COMPLETED with nothing between when all is well. */
const quiet = (output: string) =>
	output
		.split('\n')
		.every(
			(l) =>
				!l.trim()
				|| /^\d+ START /.test(l)
				|| / COMPLETED .* 0 ERRORS 0 WARNINGS /.test(l)
				|| /^Checking formatting\.\.\.|^All matched files use Prettier/.test(l)
		);

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const which = process.argv[2];
const steps = STEPS[which];
if (!steps) {
	console.error(
		`Usage: node scripts/check.ts ${Object.keys(STEPS).join(' | ')}`
	);
	process.exit(2);
}
const start = performance.now();
const results: Result[] = [];
for (const step of steps.filter((s) => s.before)) results.push(await run(step));
results.push(...(await Promise.all(steps.filter((s) => !s.before).map(run))));

for (const r of results)
	if (r.code !== 0 || (!r.step.quietWhenPassing && !quiet(r.output)))
		console.log(
			`\n── ${r.step.name} ──\n${r.output.trim()}${r.code !== 0 && r.step.hint ? `\n\n${r.step.hint}` : ''}`
		);
const width = Math.max(...results.map((r) => r.step.name.length));
console.log('');
/** Marks a step passed, failed, or found something without failing the run (warnOnly). */
function mark(r: Result) {
	if (r.code === 0) return '✓';
	return r.step.warnOnly ? '!' : '✗';
}
for (const r of results)
	console.log(
		`${mark(r)} ${r.step.name.padEnd(width)}  ${seconds(r.ms).padStart(7)}`
	);
const warned = results.filter((r) => r.code !== 0 && r.step.warnOnly);
for (const r of warned)
	console.log(
		`${r.step.name} found something to fix (above); it doesn't fail the run.`
	);
const failed = results.filter((r) => r.code !== 0 && !r.step.warnOnly);
const wallMs = performance.now() - start;
console.log(
	`${which}: ${seconds(wallMs)}${failed.length ? `, ${failed.length} failed` : ''}`
);
// The run's line in the run log, each step's time a part of it.
appendRun(
	{
		...runContext(),
		kind: which === 'types' ? 'check' : (which as RunKind),
		scope: fresh ? '--fresh' : 'full',
		wallMs: Math.round(wallMs),
		ok: !failed.length,
		parts: Object.fromEntries(
			results.map((r) => [r.step.name, Math.round(r.ms)])
		)
	},
	sleptSince()
);
process.exitCode = failed.length ? 1 : 0;
