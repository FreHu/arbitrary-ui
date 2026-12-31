// Generates the category "Where it runs": a page per place Arbitrary UI runs, each saying what that
// host adds and how to get it. Every claim is in that host's doc, which the page links.
import { type Example } from './example.ts';
import { markdownPage } from './markdown-page.ts';

/** Builds a link to a doc on GitHub: a page in the app has no repo beside it. */
const doc = (path: string) =>
	`https://github.com/FreHu/arbitrary-ui/blob/main/${path}`;

/**
 * Builds the example of host page `id` from its markdown, whose links to the repo's docs (`docs/…`,
 * `apps/…`) go to GitHub.
 */
const hostPage = (id: string, text: string): Example => {
	const page = markdownPage([
		text.replace(
			/\]\(((?:docs|apps)\/[^)]+)\)/g,
			(_, path: string) => `](${doc(path)})`
		)
	]);
	return {
		file: `where-it-runs/${id}`,
		raw: { ext: 'md', text: page.text },
		blocks: page.blocks,
		auiOptions: page.auiOptions
	};
};

/** Writes the commands the command line page runs, so a spec can check each still parses. */
export const COMMAND_LINE_COMMANDS = [
	'npx arbitrary-ui export orders.csv --open',
	'npx arbitrary-ui report orders.csv',
	// In single quotes, with none inside: bash, zsh and PowerShell all pass it on as it is.
	"npx arbitrary-ui select orders.csv '$[?@.items > 2]'",
	'npx arbitrary-ui expr orders.csv "amount / items"',
	'npx arbitrary-ui infer-schema orders.csv -o orders.schema.json'
];

/** Holds what a project's AGENTS.md says for an agent with no skills to load: one that runs shell commands. */
export const AGENTS_SNIPPET = `## Data files

To show a data file to a person, or to answer a question about its numbers, use the
arbitrary-ui command line (\`npx arbitrary-ui --help\`):

- \`arbitrary-ui export <file>\` writes one HTML page that opens offline. Export first
  with no options, look at it, and add options only for what it gets wrong, in an aui
  file beside it: \`orders.aui.json\` for \`orders.csv\`.
- \`arbitrary-ui report <file>\` prints the totals and groups the page shows, as JSON.
  Quote its numbers; never add up rows yourself.
- \`arbitrary-ui select <file> '<jsonpath>'\` and \`search <file> <text>\` read a part.
- Read every \`warning:\` it prints: the file is damaged, or an option does nothing (it names the closest field).
`;

/** Holds the markdown of each host page that is text alone, by its id. */
const PAGES: Record<string, string> = {
	'web-app': `# Web app

The web app runs in your browser at [ui.arbitrary.one/app](https://ui.arbitrary.one/app). It reads your files on your machine: nothing is uploaded.

## What it adds

- **Your files on its home page**: **Open folder**, **Open files…**, or drop a file or a folder anywhere on the page. Paste data with Ctrl+V, or with **Paste** on a phone.
- **Folders** open and stay listed between visits in Chrome and Edge on a computer, and Ctrl+S saves your changes back to the file.
- **Install it** from the browser's address bar, or Add to Home Screen on a phone: it gets an icon and a window of its own.
- **Offline**, it works after your first visit, installed or not.
- **Save view** writes what you arranged into the aui file beside your file, so it opens that way next time.
- **Export**: one page that opens offline, a PDF, the data and settings zipped, a copy with the columns you added, or a JSON Schema.

## More

What the web app adds, in full: [docs/web-app.md](docs/web-app.md).`,
	vscode: `# VS Code

The VS Code extension shows a preview beside the file you edit. It works in Cursor, Windsurf and VSCodium too, from Open VSX.

## What it adds

- **Open Arbitrary UI to the Side**, or Ctrl+K A in a data file's editor, opens a preview that follows the file you edit, saved or not.
- **Alt+click** a value in the preview to find it in the text.
- **Compare versions in Source Control**, several files, or the files of a folder.
- **Edit values in place**: a table's cells, an object's fields and markdown's text change in the file's text. The preview beside the text saves each change at once.
- **Save view** writes the aui file beside the file, and the aui file gets autocompletion from its schema.
- **Export** saves the preview as one page that opens offline, beside your file or where you say.

## Getting it

Install **Arbitrary UI** from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui), or from [Open VSX](https://open-vsx.org/extension/frehu/arbitrary-ui) for the editors built on VS Code.

## More

What the extension adds, in full: [its README](apps/vscode/README.md), which is also its Marketplace page.`,
	'command-line': `# Command line

\`arbitrary-ui\` turns a data file into the same page from a terminal, and answers questions about it as JSON. It is for you at a terminal, and for an agent that makes pages or quotes numbers.

## What it adds

- **export**: one \`.html\` page that opens offline, as the app's **Export** saves it.
- **report**: the page's numbers as JSON: each table's items, totals and groups, counted over every row.
- **select**, **search** and **expr**: a part of the file, every match of a text, what a formula gives.
- **add-fields**: a copy of the data with columns added by formula, or left out.
- **infer-schema**, **diff**, **set** and **page**: a schema from the data, two files' differences, one value changed in place, what a saved web page says about itself.
- **Pipes**: \`-\` reads the data from stdin, \`-o -\` prints the result.
- **An agent skill** for Claude Code, which holds the rules for using it.

## Getting it

Run it with \`npx arbitrary-ui\`, or install it with \`npm install -g arbitrary-ui\`. It needs Node 24 or later and makes no network requests.

Then run it on a data file of yours, here \`orders.csv\` with a status, an amount and a count of items:

\`\`\`sh
${COMMAND_LINE_COMMANDS.join('\n')}
\`\`\`

## With any agent

An agent needs only a way to run a shell command: a local model too, where the data can't leave the building. The commands print JSON, and each mistake comes back as a \`warning:\` that names the fix, such as the closest field to a misspelt one. For an agent with no skills to load, put this in your project's AGENTS.md:

\`\`\`markdown
${AGENTS_SNIPPET}\`\`\`

A pull request can show the page too: [GitHub pull requests](github-pull-requests.md).

## More

Every command and option: [docs/cli.md](docs/cli.md).`,
	'agent-chat': `# An agent's chat

Ask an agent to show you a data file, and it opens in the conversation: a table to sort, filter and search, with values you can change.

## What it adds

- **The file where you talk about it**, with no window to switch to.
- **Your changes in the file**: turn on Edit, change values, and **Save** writes them all at once. The agent is told what you changed.
- **No content for the agent**: it names the file, and the page alone gets what is in it. The agent can still open the file itself.

## Getting it

It works in chat apps that show MCP Apps from a program on your machine: Claude chats in Orca, and Claude Desktop. For Orca and the Code tab of Claude Desktop, install the Claude Code plugin:

\`\`\`sh
claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui
\`\`\`

## More

Claude Desktop's Chat tab, other chat apps, and what to do if no file shows: [docs/chat.md](docs/chat.md).`,
	'github-pull-requests': `# GitHub pull requests

A page that \`arbitrary-ui export\` writes opens on a pull request's **Artifacts** tab, where GitHub shows it in a frame that runs its scripts. It draws, sorts and searches there, with no connection and no workers.

## What it adds

- **A test run as a page**: JUnit XML, Jest's and Vitest's JSON, CTRF and TRX open as a test report with no aui file. The run's counts come first, then every test, failures first with their message, then the slowest.
- **Any data file a pull request changes**, as the page anyone can open from the pull request.

## Getting it

The command line makes the page, and GitHub's \`gh pr-artifact\` extension publishes it:

\`\`\`sh
npx vitest run --reporter=junit --outputFile=results.xml
npx arbitrary-ui export results.xml -o test-report.html
gh pr-artifact publish <pr> test-report.html --name test-report
\`\`\`

## More

The recipe, with a GitHub Actions job: [docs/cli.md](docs/cli.md#a-test-report-on-a-pull-request).`,
	'browser-extension': `# Browser extension

The browser extension shows the data a website loads as a page, in the side panel or a DevTools tab. It works in Chromium browsers.

## What it adds

- **The data a page loads**, listed: an admin page that fetches its grid from an API becomes a table to sort and filter.
- **No site at install.** It reads a tab only after you click its button there, or turn it on for a site.
- **What a page says about itself** without showing it: its title and description, its JSON-LD, the data a server-rendered page writes into its HTML.
- **A part of the page** you pick, read as a table.
- **Open in app** hands the data to the web app.

## Getting it

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal).

## More

What it reads, and when: [docs/browser-extension.md](docs/browser-extension.md).`,
	orca: `# Orca

The Orca plugin shows a data file in an Orca editor tab, as the app shows it.

## What it adds

- **An editor for data files**: Parquet files, Excel workbooks and audio files open in it by default. For text files, Orca's own editor stays the default, and you pick **Arbitrary UI** when you open one.
- **Edit values in place**: a table's cells, an object's fields, and markdown's text and blocks. The tab saves as with Orca's own editor.
- **What it can't show**: Orca gives a plugin the file's content alone. So no aui file or CSS beside it applies, and embeds stay links.

## Getting it

Install **Arbitrary UI** (\`frehu.arbitrary-ui\`) from Orca's plugin catalog.

## More

Installing it, and what it can't show: [docs/orca.md](docs/orca.md).`,
	dsh: `# DeepSeek Harness

The DeepSeek Harness plugin shows data files in a document tab as the app shows them.

## What it adds

- **A document preview** for data and audio files, with **Arbitrary UI** in the viewer menu for markdown, pictures, video and PDF files.
- **Files beside the data**: aui files, CSS, JSON Schema and audio companions apply, markdown embeds files and pictures, and links open other workspace files.
- **Edit, Save view and Read all**, with the toolbar's display settings kept for the next file.
- **Export** saves the view as one page that opens offline.

## Getting it

Install \`dsh-arbitrary-ui\` from DeepSeek Harness's Plugins page, or with \`dsh plugin --profile <profile> add dsh-arbitrary-ui\`. It needs DeepSeek Harness 0.3.0-rc.4 or later, before 0.4.0.

## More

What it does, and what it can't show: [docs/dsh.md](docs/dsh.md).`
};

export const webApp = (): Example => hostPage('web-app', PAGES['web-app']);

export const vscode = (): Example => hostPage('vscode', PAGES['vscode']);

export const commandLine = (): Example =>
	hostPage('command-line', PAGES['command-line']);

export const agentChat = (): Example =>
	hostPage('agent-chat', PAGES['agent-chat']);

export const githubPullRequests = (): Example =>
	hostPage('github-pull-requests', PAGES['github-pull-requests']);

export const browserExtension = (): Example =>
	hostPage('browser-extension', PAGES['browser-extension']);

export const orca = (): Example => hostPage('orca', PAGES['orca']);

export const dsh = (): Example => hostPage('deepseek-harness', PAGES['dsh']);

export function inYourOwnPage(): Example {
	const tag = `<script type="module" src="arbitrary-ui.js"></script>
<arbitrary-ui id="view" theme="paper" lang="en" brand="Acme Inspector"></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.options = { carrier: { format: 'chip' }, hours: { sourceUnit: 'h' } };
	view.text = responseBody;
</script>`;
	return hostPage(
		'in-your-own-page',
		`# In your own page

Under an agreement for building Arbitrary UI into a product, a company can put its view inside its own pages, with its own name under it.

## What it adds

- **One script and one tag**, \`<arbitrary-ui>\`, in any page, whatever framework it is built with.
- **Your page's styles don't reach into it**, nor its into your page.
- **Your name under the view** and your own link, with a license key.

## Getting it

Ask for an agreement on [the business page](https://ui.arbitrary.one/business#licensing). Then this is the whole setup:

\`\`\`html
${tag}
\`\`\`

[The site's home page](https://ui.arbitrary.one/) runs this tag.

## More

Attributes, options and the license key: [docs/embedding.md](docs/embedding.md).`
	);
}

/** Lists the category's pages, in the order its picker shows them (order.ts). */
export const whereItRuns = (): Example[] => [
	webApp(),
	vscode(),
	commandLine(),
	agentChat(),
	githubPullRequests(),
	browserExtension(),
	orca(),
	dsh(),
	inYourOwnPage()
];
