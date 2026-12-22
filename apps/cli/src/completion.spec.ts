import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { describe, expect, it } from 'vitest';
import { COMMAND_OPTIONS, COMMANDS, SHELLS } from './command-options';
import { completionScript } from './completion';
import { TempFolder } from './files-testing';

const folder = new TempFolder();
const hasBash = spawnSync('bash', ['-c', 'type complete']).status === 0;

/** Asks the bash script what it offers after each line's words, the last one being typed. */
function offers(lines: string[][]): string[][] {
	const script = folder.write({
		'try.sh': `${completionScript('bash')}
try() { COMP_WORDS=("$@"); COMP_CWORD=$(($# - 1)); _arbitrary_ui; echo "\${COMPREPLY[*]}"; }
${lines.map((words) => `try ${words.map((w) => `'${w}'`).join(' ')}`).join('\n')}
`
	});
	const said = spawnSync('bash', ['try.sh'], {
		cwd: dirname(script),
		encoding: 'utf8'
	});
	expect(said.stderr).toBe('');
	return said.stdout
		.split('\n')
		.slice(0, lines.length)
		.map((l) => l.split(' ').filter(Boolean));
}

describe('completionScript', () => {
	it.runIf(hasBash)(
		'offers each command the options it takes, and no other',
		() => {
			const offered = offers(COMMANDS.map((c) => ['aui', c, '-']));
			COMMANDS.forEach((c, i) => {
				const options: ParseArgsOptionsConfig = COMMAND_OPTIONS[c];
				const own = offered[i].filter((f) => f !== '--help' && f !== '-h');
				for (const flag of own) {
					const { tokens } = parseArgs({
						args: [flag],
						options,
						strict: false,
						tokens: true
					});
					const [token] = tokens;
					expect(
						token.kind === 'option' && Object.hasOwn(options, token.name),
						`${c} ${flag}`
					).toBe(true);
				}
				expect(own.filter((f) => f.startsWith('--'))).toHaveLength(
					Object.keys(options).length
				);
			});
		}
	);

	it.runIf(hasBash)(
		'offers commands, values and what help and completion take; file names are the shell’s',
		() => {
			expect(
				offers([
					['aui', 're'],
					['aui', 'export', '--theme', 'pa'],
					['aui', 'diff', '--format', ''],
					['aui', 'infer-schema', '--comments', 's'],
					['aui', 'completion', 'p'],
					['aui', 'help', 'inf'],
					['aui', 'help', 'infer-schema', ''],
					['aui', 'report', 'ord']
				])
			).toEqual([
				['report'],
				['paper'],
				['markdown', 'patch'],
				['schema', 'stdout'],
				['pwsh'],
				['infer-schema'],
				[],
				[]
			]);
			expect(completionScript('bash')).toContain('complete -o default -F');
		}
	);

	it('covers both names, every command and its options in each shell', () => {
		for (const shell of SHELLS) {
			const script = completionScript(shell);
			for (const word of ['arbitrary-ui', 'aui', ...COMMANDS, 'pwsh', 'paper'])
				expect(script, shell).toContain(word);
			for (const c of COMMANDS)
				for (const option of Object.keys(COMMAND_OPTIONS[c]))
					expect(script, shell).toContain(option);
		}
	});

	it('refuses a shell it has no script for', () => {
		expect(() => completionScript('tcsh')).toThrow(
			'completion: tcsh? One of bash, zsh, fish, pwsh.'
		);
	});
});
