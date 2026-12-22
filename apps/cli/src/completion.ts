// Prints shell completion scripts for `arbitrary-ui` and its alias `aui` (`completion <shell>`), from the
// table the command line is parsed by (command-options.ts). Where nothing of ours fits, the
// shell completes file names itself, so a name with a space in it works as it does for any command.
import {
	ARGUMENTS,
	CHOICES,
	COMMAND_OPTIONS,
	COMMANDS,
	SHELLS,
	type Command
} from './command-options';

/** Lists what may stand in place of a command. */
const GLOBAL = ['--help', '-h', '--version', '-v'];

interface CommandWords {
	name: Command;
	/** Lists its options as typed, `--help` among them. */
	flags: string[];
	/** Holds the values of each option that takes one of a few, by the option as typed. */
	values: [flag: string, choices: readonly string[]][];
	/** Holds the values of its argument, where that is one of a few. */
	argument: readonly string[];
}

const choicesOf: Readonly<Record<string, readonly string[]>> = CHOICES;

const commandWords = (): CommandWords[] =>
	COMMANDS.map((name) => {
		const options = Object.entries<{
			type: string;
			short?: string;
		}>(COMMAND_OPTIONS[name]);
		return {
			name,
			flags: [
				...options.flatMap(([long, { short }]) =>
					short ? [`--${long}`, `-${short}`] : [`--${long}`]
				),
				'--help',
				'-h'
			],
			values: options.flatMap(([long]) =>
				Object.hasOwn(choicesOf, long)
					? [[`--${long}`, choicesOf[long]] as [string, readonly string[]]]
					: []
			),
			argument: ARGUMENTS[name] ?? []
		};
	});

function bashScript(list: readonly CommandWords[]): string {
	const values = list.flatMap((c) =>
		c.values.map(
			([flag, choices]) =>
				`    ${c.name}:${flag}) words="${choices.join(' ')}" ;;`
		)
	);
	const flags = list.map(
		(c) => `      ${c.name}) words="${c.flags.join(' ')}" ;;`
	);
	const named = list
		.filter((c) => c.argument.length)
		.map((c) => `      ${c.name}) words="${c.argument.join(' ')}" ;;`);
	return `# bash completion for arbitrary-ui and aui
# Install: eval "$(arbitrary-ui completion bash)"
_arbitrary_ui() {
  local cur prev cmd words
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  cmd="\${COMP_WORDS[1]}"
  words=""
  if [[ $COMP_CWORD -eq 1 ]]; then
    words="${[...COMMANDS, ...GLOBAL].join(' ')}"
  else
    case "\${cmd}:\${prev}" in
${values.join('\n')}
    esac
    if [[ -z "$words" && "$cur" == -* ]]; then
      case "$cmd" in
${flags.join('\n')}
      esac
    elif [[ -z "$words" && $COMP_CWORD -eq 2 ]]; then
      case "$cmd" in
${named.join('\n')}
      esac
    fi
  fi
  # Without a word of ours, -o default completes file names.
  [[ -n "$words" ]] && COMPREPLY=( $(compgen -W "$words" -- "$cur") )
}
complete -o default -F _arbitrary_ui arbitrary-ui aui
`;
}

function zshScript(list: readonly CommandWords[]): string {
	const cases = list
		.map((c) => {
			const values = c.values
				.map(
					([flag, choices]) =>
						`      ${flag}) compadd -- ${choices.join(' ')}; return ;;`
				)
				.join('\n');
			return `  ${c.name})
${values && `    case "$prev" in\n${values}\n    esac\n`}    if [[ "$words[CURRENT]" == -* ]]; then
      compadd -- ${c.flags.join(' ')}
    else
      ${c.argument.length ? `(( CURRENT == 3 )) && compadd -- ${c.argument.join(' ')}` : '_files'}
    fi
    ;;`;
		})
		.join('\n');
	return `#compdef arbitrary-ui aui
# zsh completion for arbitrary-ui and aui
# Install: source <(arbitrary-ui completion zsh)
_arbitrary_ui() {
  local cmd prev
  prev="\${words[CURRENT-1]}"
  if (( CURRENT == 2 )); then
    compadd -- ${[...COMMANDS, ...GLOBAL].join(' ')}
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

function fishScript(list: readonly CommandWords[]): string {
	const lines: string[] = [
		'# fish completion for arbitrary-ui and aui',
		'# Install: arbitrary-ui completion fish | source'
	];
	for (const bin of ['arbitrary-ui', 'aui']) {
		const start = `complete -c ${bin} -n "__fish_use_subcommand"`;
		lines.push(
			`${start} -f -a "${COMMANDS.join(' ')}"`,
			`${start} -l help -s h`,
			`${start} -l version -s v`
		);
		for (const c of list) {
			const within = `complete -c ${bin} -n "__fish_seen_subcommand_from ${c.name}"`;
			const values = new Map(c.values);
			for (const [long, { type, short }] of Object.entries<{
				type: string;
				short?: string;
			}>(COMMAND_OPTIONS[c.name])) {
				const choices = values.get(`--${long}`);
				lines.push(
					[
						within,
						`-l ${long}`,
						short && `-s ${short}`,
						choices ? `-x -a "${choices.join(' ')}"` : type === 'string' && '-r'
					]
						.filter(Boolean)
						.join(' ')
				);
			}
			lines.push(`${within} -l help -s h`);
			// Offered once: after its word, the command has what it takes.
			if (c.argument.length)
				lines.push(
					`complete -c ${bin} -n "__fish_seen_subcommand_from ${c.name}; and test (count (commandline -opc)) -eq 2" -f -a "${c.argument.join(' ')}"`
				);
		}
	}
	return `${lines.join('\n')}\n`;
}

function pwshScript(list: readonly CommandWords[]): string {
	const array = (words: readonly string[]) =>
		`@(${words.map((w) => `'${w}'`).join(', ')})`;
	const flags = list.map((c) => `    '${c.name}' = ${array(c.flags)}`);
	const values = list.flatMap((c) =>
		c.values.map(
			([flag, choices]) => `    '${c.name}:${flag}' = ${array(choices)}`
		)
	);
	const named = list
		.filter((c) => c.argument.length)
		.map((c) => `    '${c.name}' = ${array(c.argument)}`);
	return `# PowerShell completion for arbitrary-ui and aui
# Install: arbitrary-ui completion pwsh | Out-String | Invoke-Expression
Register-ArgumentCompleter -Native -CommandName 'arbitrary-ui', 'aui' -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)
  $tokens = @($commandAst.CommandElements | ForEach-Object { $_.ToString() })
  $flags = @{
${flags.join('\n')}
  }
  $values = @{
${values.join('\n')}
  }
  $arguments = @{
${named.join('\n')}
  }
  # The words before the one being typed.
  $before = if ($wordToComplete -ne '') { $tokens.Count - 1 } else { $tokens.Count }
  $words = @()
  if ($before -le 1) {
    $words = ${array([...COMMANDS, ...GLOBAL])}
  } else {
    $cmd = $tokens[1]
    $key = "\${cmd}:$($tokens[$before - 1])"
    if ($values.ContainsKey($key)) { $words = $values[$key] }
    elseif ($wordToComplete.StartsWith('-')) { if ($flags.ContainsKey($cmd)) { $words = $flags[$cmd] } }
    elseif ($before -eq 2 -and $arguments.ContainsKey($cmd)) { $words = $arguments[$cmd] }
  }
  # Without a word of ours, PowerShell completes file names.
  $words | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
    [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
  }
}
`;
}

/** Generates the completion script for `shell`: bash, zsh, fish or pwsh. */
export function completionScript(shell: string): string {
	const list = commandWords();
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
			throw new Error(`completion: ${shell}? One of ${SHELLS.join(', ')}.`);
	}
}
