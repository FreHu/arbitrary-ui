// The elements common XML formats always hold as lists. XML has no brackets, so a reader can only
// count: an element written once reads as a single object, and a one-item feed or a report with one
// test would show as a card where the same file with two shows a table. A format is known by its
// root element and namespace; its lists are written as parent > child pairs of names, so `item`
// under `channel` is one and `item` elsewhere isn't. Formats with many repeating parts (UBL and CII
// invoices, ISO 20022) are left out: their schemas say it, and listing them by hand would drift.

/** Names an element without its prefix: `atom:link` is `link`. */
export const localName = (name: string) => name.slice(name.indexOf(':') + 1);

/** Gives an element's prefix: `atom` for `atom:link`, '' for none. */
const prefixOf = (name: string) => {
	const at = name.indexOf(':');
	return at < 0 ? '' : name.slice(0, at);
};

interface Format {
	/** Tells whether the root element is this format's, by its local name and namespace. */
	is: (
		root: string,
		namespace: string | undefined,
		children: string[]
	) => boolean;
	/** Lists the children that are always lists, by `parent>child` local names. */
	lists: string[];
}

const FORMATS: Format[] = [
	{
		// RSS 2.0: a channel's items and categories, and an item's categories.
		is: (root) => root === 'rss',
		lists: ['channel>item', 'channel>category', 'item>category']
	},
	{
		// Atom (RFC 4287).
		is: (root, ns) => root === 'feed' && ns === 'http://www.w3.org/2005/Atom',
		lists: [
			'feed>entry',
			'feed>link',
			'feed>category',
			'feed>author',
			'feed>contributor',
			'entry>link',
			'entry>category',
			'entry>author',
			'entry>contributor'
		]
	},
	{
		// Sitemaps (sitemaps.org).
		is: (root, ns) =>
			(root === 'urlset' || root === 'sitemapindex')
			&& ns === 'http://www.sitemaps.org/schemas/sitemap/0.9',
		lists: ['urlset>url', 'sitemapindex>sitemap']
	},
	{
		// JUnit XML, as test runners write it.
		is: (root) => root === 'testsuites' || root === 'testsuite',
		lists: [
			'testsuites>testsuite',
			'testsuite>testsuite',
			'testsuite>testcase',
			'properties>property'
		]
	},
	{
		// Visual Studio test results (TRX).
		is: (root, ns) =>
			root === 'TestRun'
			&& ns === 'http://microsoft.com/schemas/VisualStudio/TeamTest/2010',
		lists: [
			'Results>UnitTestResult',
			'TestDefinitions>UnitTest',
			'TestEntries>TestEntry',
			'TestLists>TestList'
		]
	},
	{
		// NUnit 3 results.
		is: (root) => root === 'test-run',
		lists: [
			'test-run>test-suite',
			'test-suite>test-suite',
			'test-suite>test-case',
			'properties>property'
		]
	},
	{
		// JMeter results (JTL written as XML).
		is: (root) => root === 'testResults',
		lists: [
			'testResults>httpSample',
			'testResults>sample',
			'httpSample>httpSample',
			'httpSample>assertionResult',
			'sample>sample',
			'sample>assertionResult'
		]
	},
	{
		// DMARC aggregate reports (RFC 7489, appendix C).
		is: (root) => root === 'feedback',
		lists: [
			'feedback>record',
			'auth_results>dkim',
			'auth_results>spf',
			'policy_evaluated>reason'
		]
	},
	{
		// Maven POM.
		is: (root, ns) =>
			root === 'project' && ns === 'http://maven.apache.org/POM/4.0.0',
		lists: [
			'dependencies>dependency',
			'exclusions>exclusion',
			'modules>module',
			'plugins>plugin',
			'executions>execution',
			'goals>goal',
			'repositories>repository',
			'pluginRepositories>pluginRepository',
			'developers>developer',
			'contributors>contributor',
			'licenses>license',
			'profiles>profile'
		]
	},
	{
		// XLIFF 1.2 and 2.x translation files.
		is: (root, ns) =>
			root === 'xliff'
			&& !!ns?.startsWith('urn:oasis:names:tc:xliff:document:'),
		lists: [
			'xliff>file',
			'body>trans-unit',
			'body>group',
			'group>trans-unit',
			'group>group',
			'file>unit',
			'file>group',
			'group>unit',
			'unit>segment'
		]
	},
	{
		// Android resource files (`res/values/strings.xml`).
		is: (root) => root === 'resources',
		lists: [
			'resources>string',
			'resources>string-array',
			'resources>integer-array',
			'resources>array',
			'resources>plurals',
			'resources>color',
			'resources>dimen',
			'resources>integer',
			'resources>bool',
			'resources>style',
			'resources>item',
			'string-array>item',
			'integer-array>item',
			'array>item',
			'plurals>item',
			'style>item'
		]
	},
	{
		// .NET resources (.resx): a `root` element holding `resheader`s.
		is: (root, _ns, children) =>
			root === 'root' && children.includes('resheader'),
		lists: ['root>data', 'root>resheader', 'root>assembly', 'root>metadata']
	}
];

/**
 * Finds the format of the document whose root is `root`, and returns whether a `child` under a
 * `parent` is always a list in it; undefined for a document of no known format. Only elements with
 * the root's prefix count: an RSS feed's `atom:link` is Atom's, not RSS's.
 */
export function knownLists(root: {
	name: string;
	attributes: [string, string][];
	children: { name: string }[];
}): ((parent: string, child: string) => boolean) | undefined {
	const prefix = prefixOf(root.name);
	const xmlns = prefix ? `xmlns:${prefix}` : 'xmlns';
	const namespace = root.attributes.find(([name]) => name === xmlns)?.[1];
	const format = FORMATS.find((f) =>
		f.is(
			localName(root.name),
			namespace,
			root.children.map((c) => localName(c.name))
		)
	);
	if (!format) return undefined;
	const lists = new Set(format.lists);
	return (parent, child) =>
		prefixOf(child) === prefix
		&& lists.has(`${localName(parent)}>${localName(child)}`);
}
