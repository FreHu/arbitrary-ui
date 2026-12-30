// Holds the command's help text, and cuts one command's part out of it for `<command> --help`, so
// each command's help is the same text the whole list prints.

export const HELP = `Usage:
  arbitrary-ui export <data file> [options]
  arbitrary-ui report <data file>… [options]
                                   What the page counts, as JSON: each table's rows, the rows
                                   kept by the filters in its options, its totals, its groups and
                                   the chart's measure per group. In a markdown file, each table and
                                   data block, and each file it embeds
  arbitrary-ui expr <data file> <formula> [options]
                                   What a formula gives on each table, as JSON: what it holds,
                                   its first values, the items it fails for, and the columns it
                                   can read with what each holds. With --values or --root, what
                                   it gives alone, for a script
  arbitrary-ui page <saved page.html> [options]
                                   What a web page says about itself, as JSON: its title,
                                   meta tags, canonical and hreflang links, its JSON-LD (and
                                   blocks of it that aren't valid JSON), Next.js, Nuxt and SvelteKit data
  arbitrary-ui select <data file> <jsonpath> [options]
                                   What a JSONPath query (RFC 9535) selects, as JSON: each
                                   match's path, line and value
  arbitrary-ui search <data file> <text> [options]
                                   Every key and value matching, as the app's search matches
                                   them, as JSON: each match's path, line and text
  arbitrary-ui options <data file> [options]
                                   The options that apply to the data, as JSON: each with its
                                   key, its value, and the aui file it comes from, with the
                                   "files" entry when one set it
  arbitrary-ui add-fields <data file> [options]
                                   A copy of the data with the columns its options add as real
                                   fields, and without the ones you leave out
  arbitrary-ui set <data file> <jsonpath> <value>
                                   Change the one value the query finds, in the file itself:
                                   a cell of a CSV or a markdown table, a value of a JSON file
  arbitrary-ui diff <file> <file> [<name>.aui.json] [options]
                                   The differences between two data files, under the
                                   comparison rules of their aui files
  arbitrary-ui mcp                 Show data files in an agent's chat, and let you change their
                                   values there. Your chat app starts it (see docs/cli.md)
  arbitrary-ui schema              Print the JSON Schema of an aui file
  arbitrary-ui infer-schema <data file>… [-o <file>] [--comments <schema|stdout|none>]
                                   Write a JSON Schema of the data, inferred from it: types,
                                   formats, enums, required fields (default: to stdout).
                                   Several files of one kind get one schema that fits them all
  arbitrary-ui completion <shell>  Print a completion script: bash, zsh, fish, pwsh.
                                   For bash: eval "$(arbitrary-ui completion bash)"
  arbitrary-ui <command> --help    Print that command's help
  arbitrary-ui --version           Print the version

Use - for <data file> to read stdin, in every command but set, diff and mcp. The data stays in
memory, and nothing beside it is read. JSON, JSON Lines, CSV, XML, TOML and binary files are
told by their content. For YAML, Markdown and others known by their name, give one:
  --stdin-name <name>    What the data is, such as orders.yaml; also export's title and file name

With -o -, any command that takes -o prints to stdout. -o never writes over the data file.

A command still working on its data after 60 seconds stops, writes nothing and exits 1. Reading
stdin doesn't count. --time-limit 600 gives it longer, --time-limit 0 sets no limit.

infer-schema options:
  -o, --out <file>       Write the schema there and print its path (default: to stdout)
  --comments <where>     What each rule rests on: schema, as $comment in it (default);
                         stdout, listed by data path after the path, the schema without
                         them (needs -o <file>); none, left out
  --stdin-name <name>    What the data from stdin is, such as orders.yaml
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

diff options:
  --format <markdown|patch>  A list for a ticket, or a JSON Patch (RFC 6902) from the first
                         file to the second (default: markdown)
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options <file|-|json>  Options laid over the aui files
  --data-only            Read the data file alone: no aui file, CSS or schema beside it
  --lang <tag>           The list's language: en, cs, sk, uk (default: the system's)
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

report options:
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --schema, --data-only, --lang, --locale, --tz, --keys, --select,
  --compute, --stdin-name, --time-limit  As for export: the numbers are the ones on the page export writes
                         Several files are compared, as the app opens them together: every
                         language of a project's translations, for one

expr options:
  --values               Print one table's values as a JSON array, one per item, in order:
                         [21, null, 40]. null is an item the formula failed for; stderr says
                         how many and why
  --root                 Work the formula out once for the whole document and print what it
                         gives: count(orders), or count(@) for a list
  --table <path>         The table to use, such as $.orders or $.orders[].lines
                         (needed for --values where the data has several)
  --lines                With --values or --root: one value a line (JSON Lines), for piping
                         A mistake in the formula or a field that isn't there exits 1 with
                         --values and --root; without them, the JSON says it
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --schema, --data-only, --lang, --locale, --tz, --keys, --select,
  --compute, --stdin-name, --time-limit  As for export: the formula can read the columns those compute

page options:
  --url <address>        The page's address, which its relative links resolve against
                         (default: the file's own)
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

select options:
  --values               Print the values only, without paths and lines
  --lines                One match a line (JSON Lines), for piping
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options, --data-only, --stdin-name, --time-limit    As for export

options options:
  -o, --out <file>       Write it there and print its path (default: to stdout)
  --options <file|-|json>  Options laid over the aui files; each one it sets says --options
  --data-only            Read the data file alone: no aui file beside it
  --stdin-name <name>    What the data from stdin is, such as orders.yaml
  --lang <tag>           The labels' language: en, cs, sk, uk (default: the system's)
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

search options:
  --words                Match items that hold every word of <text>, in any of their values
  --regex                Read <text> as a regular expression, in which case matters
                         (default: <text> as typed, case and accents aside)
  --select <jsonpath>    Search only what this query finds (default: the select option)
  --max <n>              List the first n matches, count the rest (default: 1000)
  --locale <tag>, --tz <zone>  How numbers and dates read, which matches too
                         (default: the system's)
  --lines, -o, --options, --data-only, --stdin-name, --time-limit    As for select

add-fields options:
  -o, --out <file|->     Where to write the copy (default: <name>.with-fields.<ext> here).
                         stderr says what each table gained and lost: dropped $.orders: email
  --compute <name=formula>  Add a column worked out by a formula; repeat it for more. Where it
                         fails for an item, the copy has null and stderr says how many and why.
                         A mistake, or a column that isn't there, exits 1
  --drop <names>         Leave these columns out: --drop 'price,qty', quoted, as PowerShell
                         splits at commas. Repeatable
  --pick <names>         Leave out all but these
  --drop-hidden          Leave out every field whose options set hidden, wherever it is
  --table <path>         The list --drop, --pick and --compute apply to, such as
                         $.orders[].lines (default: the outermost lists). Repeatable
                         A name or table that matches nothing exits 1 and writes nothing. A
                         column a failed formula reads isn't left out: that exits 1 too
  --options, --schema, --data-only, --stdin-name, --time-limit    As for export

set options:
  --locale <tag>         As for export: how a file that isn't UTF-8 is read
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

Export options:
  -o, --out <file>       Where to write the page (default: <name>.html here)
  --stdin-name <name>    What the data from stdin is, such as orders.yaml
  --options <file|-|json>  Options laid over the ones beside the data; - reads stdin
  --schema <file|-|json> A JSON Schema of the data, in place of the one beside it
  --compute <name=formula>  A column worked out by a formula, on the data's one table (or the
                         one --select picks); repeat it for more. As the compute option
  --css <file|->         CSS after the data's own
  --theme <name|file>    slate (default), color-blind-safe, paper, nord, raw, terminal, or a .theme.css
  --data-only            Read the data file alone: no aui file, CSS or schema beside it
  --lang <tag>           The page's language: en, cs, sk, uk (default: the system's)
  --locale <tag>         Numbers and dates in this regional format (default: --lang, else the reader's)
  --tz <zone>            Times in this zone (default: the reader's)
  --dates <absolute|relative>
  --keys <labels|names>  Headings from the keys' labels or as written
  --dark, --light        Default: as the reader's device is set
  --fonts <system|app>   The reader's own fonts (default), or Inter and JetBrains Mono in the page (bigger)
  --title <text>         Default: the heading option, else the file's name
  --brand <text>         The line under the page (default: Arbitrary UI, linking to its site)
  --brand-link <url>     Where --brand links: an http or https address (default: no link)
  --no-brand             No line under the page
                         The brand flags need a license key: ARBITRARY_UI_LICENSE_KEY,
                         or the file license-key in your config folder (see docs/cli.md)
  --select <jsonpath>    Only what this JSONPath query (RFC 9535) finds: one match, or a list of them
  --readable-data        The data as JSON a text editor can read (default: compressed, many times smaller)
  --open                 Open the page in the default browser
  --time-limit <seconds>  Stop if it is still working after this long (default: 60; 0: no limit)

aui is the same command, shorter: aui export orders.json
`;

/** Holds the help's paragraphs: the usage list, then each command's options. */
const PARAGRAPHS = HELP.split(/\n\n/);

/** Finds a command's usage lines, each with the lines that say what it does. */
function usageOf(command: string): string[] {
	const lines = PARAGRAPHS[0].split('\n');
	const out: string[] = [];
	let mine = false;
	for (const line of lines) {
		const usage = /^ {2}arbitrary-ui (\S+)/.exec(line);
		if (usage) mine = usage[1] === command;
		else if (!/^ {3,}/.test(line)) mine = false;
		if (mine) out.push(line);
	}
	return out;
}

/** Finds the paragraph listing a command's options (`report options:`), if it has one. */
const optionsOf = (command: string) =>
	PARAGRAPHS.find((p) =>
		p.toLowerCase().startsWith(`${command.toLowerCase()} options:\n`)
	);

/** Lists the commands whose options a paragraph refers to: `As for export`. */
const referred = (paragraph: string) =>
	[...paragraph.matchAll(/As for (\w[\w-]*)/g)].map((m) => m[1]);

/**
 * Cuts a command's part out of HELP: its usage, its options, and the options of the commands those
 * refer to (`As for export`). Undefined for a name HELP doesn't list.
 */
export function commandHelp(command: string): string | undefined {
	const usage = usageOf(command);
	if (!usage.length) return undefined;
	const parts = [`Usage:\n${usage.join('\n')}`];
	const seen = new Set<string>();
	const add = (name: string) => {
		if (seen.has(name)) return;
		seen.add(name);
		const options = optionsOf(name);
		if (!options) return;
		parts.push(options.trimEnd());
		for (const other of referred(options)) add(other);
	};
	add(command);
	return `${parts.join('\n\n')}\n`;
}

/** Tells whether arguments ask for help (`--help`, `-h`) before any `--`, after which they are text. */
export function asksHelp(args: readonly string[]): boolean {
	const end = args.indexOf('--');
	return (end < 0 ? args : args.slice(0, end)).some(
		(a) => a === '--help' || a === '-h'
	);
}
