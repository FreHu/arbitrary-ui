// The plugin and every doc set the chat's server up with one and the same command. Claude Code matches a plugin's
// server with one added by hand by its command: with another, someone who followed both would have the tool twice.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { tracked } from './tracked-files';
import plugin from '../../plugins/arbitrary-ui/.claude-plugin/plugin.json';
import { repoRoot } from '../lib/run.ts';

const { command, args } = plugin.mcpServers['arbitrary-ui'];
const line = [command, ...args].join(' ');

/** Lists the server's commands a text gives, on a line or as a config file's `command` and `args`. */
const commandsIn = (text: string) => [
	...(text.match(/npx [^\n`]*\barbitrary-ui\S* mcp\b/g) ?? []),
	...[...text.matchAll(/"command": "(npx)",\s*"args": (\[[^\]]*\])/g)].map(
		(m) => [m[1], ...(JSON.parse(m[2]) as string[])].join(' ')
	)
];

it('sets the chat up with one command, everywhere', () => {
	const found = tracked
		.filter((f) => /\.(?:md|json|ts)$/.test(f) && !f.includes('.spec.'))
		.flatMap((f) =>
			commandsIn(readFileSync(path.join(repoRoot, f), 'utf8')).map((c) => [
				f,
				c
			])
		);
	expect(found.length).toBeGreaterThan(2);
	expect(found.filter(([, c]) => c !== line)).toEqual([]);
});
