// The examples' "Where it runs" pages tell a reader what to type: each command they show must still
// be one, with options it still takes, or the page lies to whoever copies it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { commandHelp } from './help';

const PAGES = join(
	import.meta.dirname,
	'..',
	'..',
	'..',
	'packages',
	'examples',
	'src',
	'where-it-runs'
);

/** Lists the arbitrary-ui command lines in a page's sh blocks. */
function commandsIn(markdown: string): string[] {
	const blocks = [...markdown.matchAll(/```sh\n([\s\S]*?)```/g)].map(
		(m) => m[1]
	);
	return (
		blocks
			.flatMap((b) => b.split('\n'))
			// Where it is run: `claude plugin install` and `claude mcp add` name a plugin and a server the same.
			.map(
				(l) =>
					/(?:^|\| |\bnpx (?:-y )?)arbitrary-ui(?:@latest)? (.*)$/.exec(
						l.trim()
					)?.[1]
			)
			.filter((l): l is string => !!l)
	);
}

describe('the commands the Where it runs pages show', () => {
	const pages = readdirSync(PAGES).filter((f) => f.endsWith('.md'));
	const shown = pages.flatMap((p) =>
		commandsIn(readFileSync(join(PAGES, p), 'utf8')).map((c) => [p, c])
	);

	it('give the AGENTS.md snippet as docs/cli.md does', () => {
		const block = (text: string) =>
			/```markdown\n([\s\S]*?)```/.exec(text)?.[1];
		const page = block(readFileSync(join(PAGES, 'command-line.md'), 'utf8'));
		const doc = readFileSync(
			join(PAGES, '..', '..', '..', '..', 'docs', 'cli.md'),
			'utf8'
		);
		expect(page).toBeTruthy();
		expect(block(doc.slice(doc.indexOf('## For agents')))).toBe(page);
	});

	it('are found on the pages', () => {
		expect(shown.map(([p]) => p)).toEqual(
			expect.arrayContaining(['command-line.md', 'github-pull-requests.md'])
		);
	});

	it.each(shown)(
		'%s: arbitrary-ui %s is a command with those options',
		(_, line) => {
			const [command, ...rest] = line.split(/\s+/);
			const help = commandHelp(command);
			expect(help, `no command ${command}`).toBeDefined();
			for (const flag of rest.filter((w) => /^--?[a-z]/.test(w)))
				expect(help, `${command} takes no ${flag}`).toContain(flag);
		}
	);
});
