// Writes one CSV row per case and arm from eval results: mean score, cost, turns and seconds per run.
// Usage: node plugins/arbitrary-ui/evals/arms.mjs evals/results/<run>/aggregate-result.json [model label]
import { readFileSync } from 'node:fs';
const [file, model = ''] = process.argv.slice(2);
const result = JSON.parse(readFileSync(file, 'utf8'));
const mean = (xs) =>
	xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
const rows = [];
for (const c of result.cases) {
	for (const [arm, runs] of Object.entries(c.arms ?? {})) {
		if (!runs?.length) continue;
		rows.push([
			model,
			c.name,
			arm,
			runs.length,
			mean(runs.map((r) => r.score ?? 0)).toFixed(2),
			mean(runs.map((r) => r.costUsd ?? 0)).toFixed(4),
			mean(runs.map((r) => r.turns ?? 0)).toFixed(1),
			mean(runs.map((r) => r.durationSeconds ?? 0)).toFixed(0)
		]);
	}
}
console.log(rows.map((r) => r.join(',')).join('\n'));
