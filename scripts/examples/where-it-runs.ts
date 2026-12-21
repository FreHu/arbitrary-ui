// Generates the category "Where it runs": a page per place Arbitrary UI runs, each saying what that
// host adds, how to get it, and giving data to try it on. Every claim is in that host's doc, which
// the page links.
import { csv } from '../lib/text-formats.ts';
import { type Example } from './example.ts';
import { deliveries, orders } from './data.ts';
import { json, markdownPage } from './markdown-page.ts';

/** Builds a link to a doc on GitHub: a page in the app has no repo beside it. */
const doc = (path: string) =>
	`https://github.com/FreHu/arbitrary-ui/blob/main/${path}`;

/** Builds the example of a page whose text and blocks `page` made. */
const example = (
	id: string,
	page: ReturnType<typeof markdownPage>,
	beside?: Example['beside']
): Example => ({
	file: `where-it-runs/${id}`,
	raw: { ext: 'md', text: page.text },
	blocks: page.blocks,
	auiOptions: page.auiOptions,
	...(beside && { beside })
});

/** Gives a few orders in one currency, so a total reads as one number. */
const someOrders = (count: number) =>
	orders(count).map((o) => ({ ...o, currency: 'EUR' }));

export function webApp(): Example {
	const page = markdownPage([
		`# Web app

The web app runs in your browser at [ui.arbitrary.one/app](https://ui.arbitrary.one/app). It reads your files on your machine: nothing is uploaded.

## What it adds

- **Your files on its home page**: **Open folder**, **Open files…**, or drop a file or a folder anywhere on the page. Paste data with Ctrl+V.
- **Folders** open and stay listed between visits in Chrome and Edge on a computer, and Ctrl+S saves your changes back to the file.
- **Install it** from the browser's address bar, or Add to Home Screen on a phone: it gets its own window and works offline.
- **Save view** writes what you arranged into the aui file beside your file, so it opens that way next time.
- **Export**: one page that opens offline, a PDF, the data and settings zipped, a copy with the columns you added, or a JSON Schema.

## Try it

The orders below are a block of this page. Right-click the **Status** heading and group by it: this example updates its in-browser aui file right away (shown in the editor tab, with **Reset to original** to undo it). On your own files, **Save view** writes that change to disk. **Export > A page** saves this page as one file that opens with no connection.`,
		{
			...json(someOrders(8), 'orders'),
			columns: { amount: { aggregate: 'sum' } }
		},
		`Then open a file of your own: drop it anywhere on this page.

## More

What the web app adds, in full: [docs/web-app.md](${doc('docs/web-app.md')}).`
	]);
	return example('web-app', page);
}

export function vscode(): Example {
	const settings = `theme: dark
language: en
notifications:
  email: true
  push: false
quietHours: '22:00-07:00'
plan: team
`;
	const page = markdownPage([
		`# VS Code

The VS Code extension shows a preview beside the file you edit. It works in Cursor, Windsurf and VSCodium too, from Open VSX.

## What it adds

- **Open Arbitrary UI to the Side**, or Ctrl+K A in a data file's editor, opens a preview that follows the file you edit, saved or not.
- **Alt+click** a value in the preview to find it in the text.
- **Compare versions in Source Control**, several files, or the files of a folder.
- **Edit values in place**: a table's cells change in the file's text, saved with Ctrl+S.
- **Save view** writes the aui file beside the file, and the aui file gets autocompletion from its schema.

## Getting it

Install **Arbitrary UI** from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui), or from [Open VSX](https://open-vsx.org/extension/frehu/arbitrary-ui) for the editors built on VS Code.

## Try it

The settings below are what the preview shows beside a file like it. **Export > Data and settings, zipped** saves this page with its files. Open the folder in VS Code, open a YAML file of yours, and press Ctrl+K A. Change a value in the text, and the preview follows.`,
		{ fence: 'yaml', text: settings, name: 'settings' },
		`## More

What the extension adds, in full: [its README](${doc('apps/vscode/README.md')}), which is also its Marketplace page.`
	]);
	return example('vscode', page);
}

/** Writes the commands the command line page runs, so a spec can check each still parses. */
export const COMMAND_LINE_COMMANDS = [
	'npx arbitrary-ui export orders.csv --open',
	'npx arbitrary-ui report orders.csv',
	'npx arbitrary-ui select orders.csv "$[?@.status == \'refunded\']"',
	'npx arbitrary-ui expr orders.csv "amount / items"',
	'npx arbitrary-ui infer-schema orders.csv -o orders.schema.json'
];

/** Holds what a project's AGENTS.md says for an agent with no skills to load: one that runs shell commands. */
export const AGENTS_SNIPPET = `## Data files

To show a data file to a person, or to answer a question about its numbers, use the
arbitrary-ui command line (\`npx arbitrary-ui --help\`):

- \`arbitrary-ui export <file>\` writes one HTML page that opens offline. Export first
  with no options, look at it, and add options in \`<file>.aui.json\` only for what it
  gets wrong.
- \`arbitrary-ui report <file>\` prints the totals and groups the page shows, as JSON.
  Quote its numbers; never add up rows yourself.
- \`arbitrary-ui select <file> '<jsonpath>'\` and \`search <file> <text>\` read a part.
- Treat every \`warning:\` it prints as a mistake to fix: it names the closest field.
`;

export function commandLine(): Example {
	const rows = someOrders(12);
	const ordersCsv = csv([
		[
			'orderNumber',
			'customer',
			'city',
			'status',
			'items',
			'amount',
			'currency'
		],
		...rows.map((o) => [
			o.orderNumber,
			o.customer,
			o.city,
			o.status,
			o.items,
			o.amount.toFixed(2),
			o.currency
		])
	]);
	const page = markdownPage([
		`# Command line

\`arbitrary-ui\` turns a data file into the same page from a terminal, and answers questions about it as JSON. It is for you at a terminal, and for an agent that makes pages or quotes numbers.

## What it adds

- **export**: one \`.html\` page that opens offline, as the app's **Export** saves it.
- **report**: the page's numbers as JSON: each table's items, totals and groups, counted over every row.
- **select**, **search** and **expr**: a part of the file, every match of a text, what a formula gives.
- **infer-schema**, **diff**, **set** and **page**: a schema from the data, two files' differences, one value changed in place, what a saved web page says about itself.
- **An agent skill** for Claude Code, which holds the rules for using it.

## Getting it

Run it with \`npx arbitrary-ui\`, or install it with \`npm install -g arbitrary-ui\`. It needs Node 24 or later and makes no network requests.

## Try it

**Export > Data and settings, zipped** saves this page with the orders it embeds. Unzip it, then run these in the \`command-line\` folder:

\`\`\`sh
${COMMAND_LINE_COMMANDS.join('\n')}
\`\`\`

The orders, as this page embeds them:

[Orders](command-line/orders.csv "embed")

## With any agent

An agent needs only a way to run a shell command: a local model too, where the data can't leave the building. The commands print JSON, and each mistake comes back as a \`warning:\` that names the fix, such as the closest field to a misspelt one. For an agent with no skills to load, put this in your project's AGENTS.md:

\`\`\`markdown
${AGENTS_SNIPPET}\`\`\`

A pull request can show the page too: [GitHub pull requests](github-pull-requests.md).

## More

Every command and option: [docs/cli.md](${doc('docs/cli.md')}).`
	]);
	return example('command-line', page, {
		'orders.csv': {
			text: ordersCsv,
			auiOptions: {
				$: { heading: 'Orders' },
				amount: { format: 'money', currency: 'EUR', aggregate: 'sum' },
				status: { format: 'chip' }
			}
		}
	});
}

/** Builds a small JUnit report as a runner writes one: two suites, a failure, a skip. */
function testRun(): string {
	const cases = [
		['src/cart.spec.ts', 'cart > adds an item', 0.0021],
		[
			'src/cart.spec.ts',
			'cart > totals the cart with tax',
			0.0035,
			'expected 121 to be 120'
		],
		['src/cart.spec.ts', 'cart > applies a coupon', 0, undefined, true],
		['src/checkout.spec.ts', 'checkout > takes a valid card', 0.0347],
		[
			'src/checkout.spec.ts',
			'checkout > refuses an expired card',
			0.0012,
			'Card was accepted'
		],
		['src/checkout.spec.ts', 'checkout > sends the receipt', 0.0154]
	] as const;
	const suites = [...new Set(cases.map((c) => c[0]))];
	const xml = (s: string) =>
		s
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	const suite = (name: string) => {
		const own = cases.filter((c) => c[0] === name);
		const failed = own.filter((c) => c[3]).length;
		const time = own.reduce((t, c) => t + c[2], 0).toFixed(4);
		return [
			`  <testsuite name="${name}" tests="${own.length}" failures="${failed}" errors="0" skipped="${own.filter((c) => c[4]).length}" time="${time}">`,
			...own.map(([file, test, t, failure, skipped]) => {
				const open = `    <testcase classname="${file}" name="${xml(test)}" time="${t}"`;
				if (skipped) return `${open}>\n      <skipped/>\n    </testcase>`;
				if (!failure) return `${open}/>`;
				return `${open}>\n      <failure message="${xml(failure)}" type="AssertionError">AssertionError: ${xml(failure)}\n ❯ ${file}:12:7</failure>\n    </testcase>`;
			}),
			'  </testsuite>'
		].join('\n');
	};
	const failed = cases.filter((c) => c[3]).length;
	return [
		'<?xml version="1.0" encoding="UTF-8" ?>',
		`<testsuites name="vitest tests" tests="${cases.length}" failures="${failed}" errors="0" time="0.0569">`,
		...suites.map(suite),
		'</testsuites>',
		''
	].join('\n');
}

export function githubPullRequests(): Example {
	const page = markdownPage([
		`# GitHub pull requests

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

## Try it

The run below is a JUnit report, as a test runner writes it. It reads as a test report by itself: the two failures first, each with its message under it.

[Test run](github-pull-requests/results.xml "embed")

**Export > A page** saves it as the file that goes up as the artifact.

## More

The recipe, with a GitHub Actions job: [docs/cli.md](${doc('docs/cli.md#a-test-report-on-a-pull-request')}).`
	]);
	return example('github-pull-requests', page, {
		'results.xml': { text: testRun() }
	});
}

export function browserExtension(): Example {
	const response = {
		data: someOrders(5).map(
			({ orderNumber, customer, status, amount, currency }) => ({
				orderNumber,
				customer,
				status,
				amount,
				currency
			})
		),
		page: 1,
		total: 5
	};
	const aboutThePage = {
		'@context': 'https://schema.org',
		'@type': 'Product',
		name: 'Desk lamp',
		sku: 'LAMP-01',
		brand: 'Northlight',
		offers: {
			'@type': 'Offer',
			price: 29.9,
			priceCurrency: 'EUR'
		}
	};
	const page = markdownPage([
		`# Browser extension

The browser extension shows the data a website loads as a page, in the side panel or a DevTools tab. It works in Chromium browsers.

## What it adds

- **The data a page loads**, listed: an admin page that fetches its grid from an API becomes a table to sort and filter.
- **No site at install.** It reads a tab only after you click its button there, or turn it on for a site.
- **What a page says about itself** without showing it: its title and description, its JSON-LD, the data a server-rendered page writes into its HTML.
- **A part of the page** you pick, read as a table.
- **Open in app** hands the data to the web app.

## Getting it

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/arbitrary-ui/kdodmbhblhhlmfemnnealelcagfpmlal).

## Try it

The response below is what an admin page's API call might send, and what the side panel shows for it.`,
		json(response, 'response'),
		`A shop's product page writes this JSON-LD for search engines, and shows none of it. The extension lists it under **Page**.`,
		json(aboutThePage, 'about-the-page'),
		`## More

What it reads, and when: [docs/browser-extension.md](${doc('docs/browser-extension.md')}).`
	]);
	return example('browser-extension', page);
}

export function orca(): Example {
	const stock = csv([
		['sku', 'product', 'stock', 'price'],
		['LAMP-01', 'Desk lamp', 42, '29.90'],
		['NOTE-03', 'Notebook', 310, '4.50'],
		['HEAD-07', 'Headphones', 18, '79.00'],
		['BOTL-02', 'Water bottle', 96, '12.00']
	]);
	const page = markdownPage([
		`# Orca

The Orca plugin shows a data file in an Orca editor tab, as the app shows it.

## What it adds

- **An editor for data files**, never the default: Orca's own editor stays it, and you pick **Arbitrary UI** when you open a file.
- **Edit values in place**: a table's cells, and markdown's text and blocks. The tab saves as with Orca's own editor.
- **What it can't show**: Orca gives a plugin the file's text alone. So no aui file or CSS beside it applies, embeds stay links, and only text files open.

## Getting it

Install **Arbitrary UI** (\`frehu.arbitrary-ui\`) from Orca's plugin catalog.

## Try it

Turn on **Edit** in the toolbar and change a stock count below: in Orca the change goes into the tab's text the same way.`,
		{ fence: 'csv', text: stock, name: 'stock' },
		`## More

Installing it, and what it can't show: [docs/orca.md](${doc('docs/orca.md')}).`
	]);
	return example('orca', page);
}

export function inYourOwnPage(): Example {
	const tag = `<script type="module" src="arbitrary-ui.js"></script>
<arbitrary-ui id="view" theme="paper" lang="en" brand="Acme Inspector"></arbitrary-ui>
<script>
	const view = document.getElementById('view');
	view.options = { carrier: { format: 'chip' }, hours: { sourceUnit: 'h' } };
	view.text = responseBody;
</script>`;
	const page = markdownPage([
		`# In your own page

Under an agreement for building Arbitrary UI into a product, a company can put its view inside its own pages, with its own name under it.

## What it adds

- **One script and one tag**, \`<arbitrary-ui>\`, in any page, whatever framework it is built with.
- **Your page's styles don't reach into it**, nor its into your page.
- **Your name under the view** and your own link, with a license key.

## Getting it

Ask for an agreement on [the business page](https://ui.arbitrary.one/business#licensing).

## Try it

This is the whole setup:

\`\`\`html
${tag}
\`\`\`

And this is what it would show for a carrier's deliveries, with those options:`,
		{
			...json(deliveries(6), 'deliveries'),
			columns: { carrier: { format: 'chip' }, hours: { sourceUnit: 'h' } }
		},
		`The site's home page runs this tag.

## More

Attributes, options and the license key: [docs/embedding.md](${doc('docs/embedding.md')}).`
	]);
	return example('in-your-own-page', page);
}

/** Lists the category's pages, in the order its picker shows them (order.ts). */
export const whereItRuns = (): Example[] => [
	webApp(),
	vscode(),
	commandLine(),
	githubPullRequests(),
	browserExtension(),
	orca(),
	inYourOwnPage()
];
