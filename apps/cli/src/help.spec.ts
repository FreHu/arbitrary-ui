import { describe, expect, it } from 'vitest';
import { COMMAND_OPTIONS, COMMANDS } from './command-options';
import { asksHelp, commandHelp, HELP } from './help';

/** Lists the commands HELP's usage names. */
const commands = [...HELP.matchAll(/^ {2}arbitrary-ui ([a-z][\w-]*)/gm)].map(
	(m) => m[1]
);

describe('commandHelp', () => {
	it('gives every command its usage, cut from HELP as written', () => {
		expect(commands).toContain('report');
		for (const c of commands) {
			const help = commandHelp(c)!;
			expect(help).toMatch(new RegExp(`^Usage:\\n {2}arbitrary-ui ${c}\\b`));
			for (const paragraph of help.trimEnd().split('\n\n'))
				expect(HELP).toContain(paragraph.replace(/^Usage:\n/, ''));
		}
	});

	it('gives a command its own options and those it refers to, not the others', () => {
		const help = commandHelp('report')!;
		expect(help).toContain('report options:');
		expect(help).toContain('Export options:');
		expect(help).toContain('--readable-data');
		expect(help).not.toContain('diff options:');
		expect(help).not.toContain('arbitrary-ui export');
		expect(help).toMatch(/chart's measure per group/);
	});

	it('follows a reference through another command, once each', () => {
		const help = commandHelp('search')!;
		expect(help.match(/select options:/g)).toHaveLength(1);
		expect(help.match(/Export options:/g)).toHaveLength(1);
	});

	it('gives a command without options its usage alone', () => {
		expect(commandHelp('schema')).toBe(
			'Usage:\n  arbitrary-ui schema              Print the JSON Schema of an aui file\n'
		);
	});

	it('names every command and each option it takes, and no other', () => {
		expect(new Set(commands)).toEqual(
			new Set(COMMANDS.filter((c) => c !== 'help'))
		);
		const known = new Set<string>(
			COMMANDS.flatMap((c) => Object.keys(COMMAND_OPTIONS[c]))
		);
		for (const c of COMMANDS) {
			const help = commandHelp(c) ?? '';
			for (const option of Object.keys(COMMAND_OPTIONS[c]))
				expect(help, c).toContain(`--${option}`);
		}
		for (const [, option] of HELP.matchAll(/--([a-z][\w-]*)/g))
			if (option !== 'help' && option !== 'version')
				expect(known).toContain(option);
	});

	it('knows no command HELP leaves out', () => {
		expect(commandHelp('nope')).toBeUndefined();
	});
});

describe('asksHelp', () => {
	it('finds --help and -h among the flags, not after --', () => {
		expect(asksHelp(['orders.json', '--help'])).toBe(true);
		expect(asksHelp(['-h'])).toBe(true);
		expect(asksHelp(['orders.json', '--', '-h'])).toBe(false);
		expect(asksHelp(['orders.json', '--values'])).toBe(false);
	});
});
