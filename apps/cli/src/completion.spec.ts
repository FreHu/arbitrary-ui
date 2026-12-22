import { describe, expect, it } from 'vitest';
import { completionScript, SHELLS } from './completion';

describe('completionScript', () => {
	it('generates completions for every supported shell covering both binaries, commands, flags and choices', () => {
		for (const shell of SHELLS) {
			const script = completionScript(shell);
			expect(script).toContain('arbitrary-ui');
			expect(script).toContain('aui');
			for (const cmd of [
				'export',
				'report',
				'expr',
				'page',
				'select',
				'search',
				'options',
				'add-fields',
				'set',
				'diff',
				'schema',
				'infer-schema'
			])
				expect(script).toContain(cmd);
			expect(script).toContain('compute');
			expect(script).toContain('theme');
			expect(script).toContain('paper');
			expect(script).toContain('markdown');
			expect(script).toContain('patch');
			expect(script).toContain('pwsh');
		}
	});

	it('includes bash syntax markers and rejects unknown shells', () => {
		expect(completionScript('bash')).toContain(
			'complete -F _arbitrary_ui arbitrary-ui aui'
		);
		expect(completionScript('zsh')).toContain('#compdef arbitrary-ui aui');
		expect(completionScript('fish')).toContain('complete -c arbitrary-ui');
		expect(completionScript('pwsh')).toContain('Register-ArgumentCompleter');
		expect(() => completionScript('tcsh')).toThrow(
			/--comp: tcsh\? One of bash, zsh, fish, pwsh\./
		);
	});
});
