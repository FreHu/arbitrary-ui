// Prints shell completion scripts for `arbitrary-ui` and its alias `aui` (`--comp <shell>`).
// Commands and flags are read straight from HELP (help.ts), and enum values from the real lists,
// so completions stay in step with the CLI without a second table to maintain.
import { builtInName, builtInThemes } from '@arbitrary-ui/viewer/themes/index';
import { DIFF_FORMATS } from './diff-files';
import { commandHelp, HELP } from './help';
import { COMMENT_PLACES } from './infer-schema';

export const SHELLS = ['bash', 'zsh', 'fish', 'pwsh'] as const;
export type Shell = (typeof SHELLS)[number];

const GLOBAL_FLAGS = ['--help', '-h', '--version', '-v', '--comp'] as const;
const LANGUAGES = ['en', 'cs', 'sk', 'uk'] as const;

interface CommandSpec {
	name: string;
	flags: string[];
	values: Record<string, readonly string[]>;
}

/** Lists every subcommand HELP names (excluding `<command>` and `--` global flags). */
function commandNames(): string[] {
	const usage = HELP.split(/\n\n/)[0];
	const names = new Set<string>();
	for (const match of usage.matchAll(/^ {2}arbitrary-ui ([a-z][\w-]*)/gm))
		names.add(match[1]);
	return [...names];
}

/** Extracts every `--flag` and `-o` named in a command's option sections (not its description prose). */
function flagsOf(command: string): string[] {
	const text = commandHelp(command);
	if (!text) return [];
	const flags = new Set<string>();
	for (const line of text.split('\n')) {
		if (!/^ {2}-/.test(line)) continue;
		const head = line.trim().split(/ {2,}/)[0];
		for (const m of head.matchAll(/--[a-z][\w-]*|-[a-z]/g)) flags.add(m[0]);
	}
	return [...flags];
}

/** Maps each flag with a small fixed set of choices to those choices. */
function valueChoices(command: string, flags: readonly string[]) {
	const themeNames = builtInThemes
		.map(builtInName)
		.filter((n): n is string => n !== undefined);
	const known: Record<string, readonly string[]> = {
		'--theme': themeNames,
		'--dates': ['absolute', 'relative'],
		'--keys': ['labels', 'names'],
		'--fonts': ['app', 'system'],
		'--lang': LANGUAGES,
		'--comments': COMMENT_PLACES,
		...(command === 'diff' && { '--format': DIFF_FORMATS })
	};
	const out: Record<string, readonly string[]> = {};
	for (const f of flags) if (known[f]) out[f] = known[f];
	return out;
}

/** Collects every subcommand's flags and fixed value choices. */
function specs(): CommandSpec[] {
	return commandNames().map((name) => {
		const flags = flagsOf(name);
		return { name, flags, values: valueChoices(name, flags) };
	});
}

function bashScript(list: readonly CommandSpec[]): string {
	const commands = list.map((c) => c.name).join(' ');
	const valueCases: string[] = [];
	const seenFlagValues = new Map<string, string>();
	for (const c of list) {
		for (const [flag, vals] of Object.entries(c.values)) {
			const key = `${c.name}:${flag}`;
			seenFlagValues.set(key, vals.join(' '));
		}
	}
	const perCommandFlags = list
		.map((c) => `      ${c.name}) opts="${c.flags.join(' ')}" ;;`)
		.join('\n');
	for (const [key, vals] of seenFlagValues) {
		const [cmd, flag] = key.split(':');
		valueCases.push(
			`    ${cmd}:${flag}) COMPREPLY=( $(compgen -W "${vals}" -- "$cur") ); return 0 ;;`
		);
	}
	return `# bash completion for arbitrary-ui and aui
# Install: eval "$(arbitrary-ui --comp bash)"
_arbitrary_ui() {
  local cur prev cmd opts
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"

  if [[ $COMP_CWORD -eq 1 ]]; then
    COMPREPLY=( $(compgen -W "${commands} ${GLOBAL_FLAGS.join(' ')}" -- "$cur") )
    return 0
  fi

  if [[ "$prev" == "--comp" ]]; then
    COMPREPLY=( $(compgen -W "${SHELLS.join(' ')}" -- "$cur") )
    return 0
  fi

  cmd="\${COMP_WORDS[1]}"
  case "\${cmd}:\${prev}" in
${valueCases.join('\n')}
  esac

  if [[ "$cur" == -* ]]; then
    opts=""
    case "$cmd" in
${perCommandFlags}
    esac
    COMPREPLY=( $(compgen -W "$opts --help -h" -- "$cur") )
    return 0
  fi

  COMPREPLY=( $(compgen -f -- "$cur") )
}
complete -F _arbitrary_ui arbitrary-ui aui
`;
}

function zshScript(list: readonly CommandSpec[]): string {
	const cmdLines = list.map((c) => `    '${c.name}'`).join('\n');
	const cases = list
		.map((c) => {
			const flagWords = c.flags.join(' ');
			const valCases = Object.entries(c.values)
				.map(
					([flag, vals]) =>
						`      ${flag}) compadd -- ${vals.join(' ')}; return ;;`
				)
				.join('\n');
			const valBlock = valCases
				? `    case "$prev" in\n${valCases}\n    esac\n`
				: '';
			return `  ${c.name})
${valBlock}    if [[ "$words[CURRENT]" == -* ]]; then
      compadd -- ${flagWords} --help -h
    else
      _files
    fi
    ;;`;
		})
		.join('\n');
	return `#compdef arbitrary-ui aui
# zsh completion for arbitrary-ui and aui
# Install: source <(arbitrary-ui --comp zsh)
_arbitrary_ui() {
  local cmd prev
  prev="\${words[CURRENT-1]}"
  if (( CURRENT == 2 )); then
    local -a cmds
    cmds=(
${cmdLines}
      '--help' '-h' '--version' '-v' '--comp'
    )
    _describe 'command' cmds
    return
  fi
  if [[ "$prev" == "--comp" ]]; then
    compadd -- ${SHELLS.join(' ')}
    return
  fi
  cmd="\${words[2]}"
  case "$cmd" in
${cases}
  *) _files ;;
  esac
}
if (( \${+functions[compdef]} )); then
  compdef _arbitrary_ui arbitrary-ui aui
fi
`;
}

function fishScript(list: readonly CommandSpec[]): string {
	const lines: string[] = [
		'# fish completion for arbitrary-ui and aui',
		'# Install: arbitrary-ui --comp fish | source'
	];
	for (const bin of ['arbitrary-ui', 'aui']) {
		for (const c of list) {
			lines.push(
				`complete -c ${bin} -n "__fish_use_subcommand" -a "${c.name}"`
			);
			for (const flag of c.flags) {
				const long = flag.startsWith('--') ? `-l ${flag.slice(2)}` : '';
				const short =
					!flag.startsWith('--') && flag.length === 2 ? `-s ${flag[1]}` : '';
				const vals = c.values[flag];
				const argPart = vals ? `-r -f -a "${vals.join(' ')}"` : '';
				lines.push(
					[
						`complete -c ${bin} -n "__fish_seen_subcommand_from ${c.name}"`,
						long,
						short,
						argPart
					]
						.filter(Boolean)
						.join(' ')
				);
			}
		}
		lines.push(
			`complete -c ${bin} -n "__fish_use_subcommand" -l comp -r -f -a "${SHELLS.join(' ')}"`,
			`complete -c ${bin} -n "__fish_use_subcommand" -l help -s h`,
			`complete -c ${bin} -n "__fish_use_subcommand" -l version -s v`
		);
	}
	return `${lines.join('\n')}\n`;
}

function pwshScript(list: readonly CommandSpec[]): string {
	const cmds = list.map((c) => `'${c.name}'`).join(', ');
	const globals = GLOBAL_FLAGS.map((f) => `'${f}'`).join(', ');
	const flagMap = list
		.map(
			(c) =>
				`    '${c.name}' = @(${[...c.flags, '--help', '-h'].map((f) => `'${f}'`).join(', ')})`
		)
		.join('\n');
	const valEntries: string[] = [];
	for (const c of list) {
		for (const [flag, vals] of Object.entries(c.values)) {
			valEntries.push(
				`    '${c.name}:${flag}' = @(${vals.map((v) => `'${v}'`).join(', ')})`
			);
		}
	}
	return `# PowerShell completion for arbitrary-ui and aui
# Install: arbitrary-ui --comp pwsh | Out-String | Invoke-Expression
Register-ArgumentCompleter -Native -CommandName 'arbitrary-ui', 'aui' -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)
  $tokens = $commandAst.CommandElements | ForEach-Object { $_.ToString() }
  $cmds = @(${cmds}, ${globals})
  $flags = @{
${flagMap}
  }
  $values = @{
${valEntries.join('\n')}
  }
  if ($tokens.Count -le 1 -or ($tokens.Count -eq 2 -and $wordToComplete -ne '')) {
    $cmds | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
    return
  }
  $prev = if ($wordToComplete -ne '' -and $tokens.Count -ge 2) { $tokens[-2] } else { $tokens[-1] }
  if ($prev -eq '--comp') {
    @(${SHELLS.map((s) => `'${s}'`).join(', ')}) | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
    return
  }
  $cmd = $tokens[1]
  $key = "\${cmd}:\${prev}"
  if ($values.ContainsKey($key)) {
    $values[$key] | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
    return
  }
  if ($wordToComplete.StartsWith('-') -and $flags.ContainsKey($cmd)) {
    $flags[$cmd] | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterName', $_)
    }
  }
}
`;
}

/** Generates the completion script for `shell` (`bash`, `zsh`, `fish`, or `pwsh`). */
export function completionScript(shell: string): string {
	const list = specs();
	switch (shell) {
		case 'bash':
			return bashScript(list);
		case 'zsh':
			return zshScript(list);
		case 'fish':
			return fishScript(list);
		case 'pwsh':
			return pwshScript(list);
		default:
			throw new Error(`--comp: ${shell}? One of ${SHELLS.join(', ')}.`);
	}
}
