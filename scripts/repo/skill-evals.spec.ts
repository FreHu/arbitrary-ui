// The agent skill's text holds none of its evals' answers. An example in the skill that reuses an
// eval's data and figures lets the agent copy them, and the eval then measures recall, not the skill.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';

const plugin = path.resolve(repoRoot, 'plugins/arbitrary-ui');
const skill = path.join(plugin, 'skills/arbitrary-ui');
const evals = path.join(plugin, 'evals');

/** Holds the skill's text with digit separators taken out, so `534,450.37` and `534450.37` read alike. */
const skillText = readdirSync(skill)
	.filter((f) => f.endsWith('.md'))
	.map((f) => readFileSync(path.join(skill, f), 'utf8'))
	.join('\n')
	.replace(/(\d)[ ,](?=\d{3}\b)/g, '$1');

/** Lists each case's answers: the numbers of four or more digits its expected_outcome names. */
const answers = readdirSync(evals, { withFileTypes: true })
	.filter((d) => d.isDirectory())
	.flatMap((d) => {
		let yaml: string;
		try {
			yaml = readFileSync(path.join(evals, d.name, 'case.yaml'), 'utf8');
		} catch {
			return [];
		}
		const outcome = /expected_outcome:(.*)/.exec(yaml)?.[1] ?? '';
		return (outcome.match(/\d[\d,. ]*\d/g) ?? [])
			.map((n) => n.replace(/[, ](?=\d{3}\b)/g, ''))
			.filter((n) => n.replace(/\D/g, '').length >= 4)
			.map((n) => [d.name, n] as const);
	});

describe('the skill and its evals', () => {
	it('finds answers to check', () => {
		expect(answers.length).toBeGreaterThan(0);
	});

	it.each(answers)('%s: the skill doesn’t name its answer %s', (_, n) => {
		expect(skillText).not.toContain(n);
	});
});
