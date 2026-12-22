/**
 * Shows documents in the built `<arbitrary-ui>` tag on a page whose Content Security Policy allows only what
 * docs/embedding.md says it must, and fails on anything that policy refuses. The documents reach for what
 * loads late: the diagram and formula code, fonts, and the workers that check a schema and time markdown.
 *
 *   npm run check:element    # builds the tag first
 */
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { withBrowser } from './lib/app.ts';
import { repoRoot } from './lib/run.ts';

const BUILD = join(repoRoot, 'apps', 'element', 'build');
const SITE = 'https://page.test';
const TYPES: Record<string, string> = {
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.woff2': 'font/woff2',
	'.json': 'application/json'
};

/** Reads the policy the docs give, with the script itself allowed and all else refused. */
function documentedPolicy(): string {
	const doc = readFileSync(join(repoRoot, 'docs', 'embedding.md'), 'utf8');
	const policy = /```\n(style-src [^\n]+)\n```/.exec(doc)?.[1];
	if (!policy) throw new Error('docs/embedding.md gives no policy');
	return `default-src 'none'; script-src 'self'; ${policy}`;
}

const rows = Array.from({ length: 60 }, (_, i) => ({
	id: i,
	day: `2026-03-${String((i % 28) + 1).padStart(2, '0')}`,
	amount: i * 1.5,
	color: '#336699'
}));

/** Holds each document, and what shows once it is drawn whole. */
const DOCUMENTS: {
	name: string;
	/** Gives the tag's properties to set, in this order. */
	set: Partial<Record<'name' | 'schema' | 'options' | 'css' | 'text', string>>;
	drawn: string;
}[] = [
	{
		name: 'a table checked against a schema, with CSS of its own',
		set: {
			name: 'orders.json',
			schema: '{ "items": { "properties": { "amount": { "maximum": 10 } } } }',
			css: 'td { background-image: linear-gradient(red, blue); }',
			text: JSON.stringify(rows)
		},
		drawn: '.au-invalid'
	},
	{
		name: 'a table grouped, with a chart',
		set: {
			name: 'days.json',
			schema: '',
			options:
				'{ "$": { "groupBy": "day", "chart": "bar", "measure": "amount" } }',
			text: JSON.stringify(rows)
		},
		drawn: 'rect'
	},
	{
		name: 'markdown with a diagram',
		set: {
			name: 'page.md',
			schema: '',
			options: '{}',
			text: `# Page\n\n\`\`\`mermaid\ngraph TD; A-->B\n\`\`\`\n\n\`\`\`js\nconst a = 1;\n\`\`\`\n\n![dot](data:image/gif;base64,R0lGODlhAQABAAAAACw=)\n\n${'Some text to time. '.repeat(1000)}\n`
		},
		drawn: '.au-diagram svg, .au-mermaid svg'
	},
	{
		name: 'markdown with a formula',
		set: {
			name: 'formula.md',
			text: 'So $a^2 + b^2$:\n\n$$\n\\frac{1}{2}\n$$\n'
		},
		drawn: 'math, .katex'
	}
];

if (!existsSync(join(BUILD, 'arbitrary-ui.js')))
	throw new Error('Build the tag first: npm run build:element');

const problems: string[] = [];
await withBrowser(async (browser) => {
	const page = await browser.newPage();
	page.on('pageerror', (e) => problems.push(`threw: ${e.message}`));
	await page.exposeFunction('refused', (what: string) => problems.push(what));
	await page.addInitScript(() => {
		document.addEventListener('securitypolicyviolation', (e) =>
			(window as unknown as { refused(what: string): void }).refused(
				`${e.effectiveDirective} refused ${e.blockedURI} (${e.sourceFile}:${e.lineNumber})`
			)
		);
	});
	await page.route(`${SITE}/**`, (route) => {
		const path = new URL(route.request().url()).pathname;
		if (path === '/')
			return route.fulfill({
				headers: {
					'content-type': 'text/html',
					'content-security-policy': documentedPolicy()
				},
				body: '<!doctype html><script type="module" src="/arbitrary-ui.js"></script><arbitrary-ui></arbitrary-ui>'
			});
		const file = join(BUILD, path);
		if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
		return route.fulfill({
			contentType: TYPES[extname(file)] ?? 'application/octet-stream',
			body: readFileSync(file)
		});
	});
	await page.goto(`${SITE}/`);
	// A policy that isn't applied would pass everything.
	const applied = await page.evaluate(async () => {
		try {
			await fetch('/arbitrary-ui.js');
			return false;
		} catch {
			return true;
		}
	});
	if (!applied) problems.push('the policy was not applied');
	await page.waitForTimeout(100);
	const control = problems.findIndex((p) => p.startsWith('connect-src'));
	if (control < 0) problems.push('a refused request went unheard');
	else problems.splice(control, 1);

	for (const { name, set, drawn } of DOCUMENTS) {
		await page.evaluate(
			(o) => Object.assign(document.querySelector('arbitrary-ui')!, o),
			set
		);
		await page
			.locator(drawn)
			.first()
			.waitFor({ state: 'attached', timeout: 10_000 })
			.catch(() => problems.push(`${name}: ${drawn} never showed`));
	}
	// What starts late, such as a worker, reports late.
	await page.waitForTimeout(500);
});
if (problems.length) {
	console.error([...new Set(problems)].join('\n'));
	process.exit(1);
}
console.log(`${DOCUMENTS.length} documents shown, nothing refused.`);
