import { describe, expect, it } from 'vitest';
import { parseXml } from './xml';

/** Reads `xml` and walks `path` into the value. */
const at = (xml: string, ...path: (string | number)[]) =>
	path.reduce<unknown>(
		(v, k) => (v as Record<string | number, unknown> | undefined)?.[k],
		parseXml(xml).value
	);

describe('a known XML format with one of a repeating element', () => {
	// Each file holds one of what its format always holds as a list: it still reads as a list.
	const cases: [string, string, (string | number)[]][] = [
		[
			'an RSS feed with one item',
			'<rss version="2.0"><channel><title>N</title><item><title>A</title><category>x</category></item></channel></rss>',
			['rss', 'channel', 'item', 0, 'category', 0]
		],
		[
			'an Atom feed with one entry',
			'<feed xmlns="http://www.w3.org/2005/Atom"><title>N</title><entry><title>A</title><link href="https://a.example"/></entry></feed>',
			['feed', 'entry', 0, 'link', 0, '@href']
		],
		[
			'a sitemap with one address',
			'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://a.example/</loc></url></urlset>',
			['urlset', 'url', 0, 'loc']
		],
		[
			'a JUnit report with one test',
			'<testsuite name="s"><testcase name="t" time="0.1"/></testsuite>',
			['testsuite', 'testcase', 0, '@name']
		],
		[
			'a TRX report with one result',
			'<TestRun xmlns="http://microsoft.com/schemas/VisualStudio/TeamTest/2010"><Results><UnitTestResult testName="t" outcome="Passed"/></Results></TestRun>',
			['TestRun', 'Results', 'UnitTestResult', 0, '@outcome']
		],
		[
			'an NUnit run with one test',
			'<test-run><test-suite name="s"><test-case name="t" result="Passed"/></test-suite></test-run>',
			['test-run', 'test-suite', 0, 'test-case', 0, '@result']
		],
		[
			'a JMeter result with one sample',
			'<testResults version="1.2"><httpSample t="12" lb="home"/></testResults>',
			['testResults', 'httpSample', 0, '@lb']
		],
		[
			'a DMARC report with one record',
			'<feedback><record><row><source_ip>192.0.2.1</source_ip></row><auth_results><spf><result>pass</result></spf></auth_results></record></feedback>',
			['feedback', 'record', 0, 'auth_results', 'spf', 0, 'result']
		],
		[
			'a Maven POM with one dependency',
			'<project xmlns="http://maven.apache.org/POM/4.0.0"><dependencies><dependency><artifactId>a</artifactId></dependency></dependencies></project>',
			['project', 'dependencies', 'dependency', 0, 'artifactId']
		],
		[
			'an XLIFF 1.2 file with one string',
			'<xliff version="1.2" xmlns="urn:oasis:names:tc:xliff:document:1.2"><file><body><trans-unit id="a"><source>Hi</source></trans-unit></body></file></xliff>',
			['xliff', 'file', 0, 'body', 'trans-unit', 0, 'source']
		],
		[
			'an Android strings file with one string',
			'<resources><string name="app_name">App</string></resources>',
			['resources', 'string', 0, '@name']
		],
		[
			'a .resx file with one entry',
			'<root><resheader name="resmimetype"><value>text/microsoft-resx</value></resheader><data name="Hello"><value>Hi</value></data></root>',
			['root', 'data', 0, '@name']
		]
	];

	for (const [name, xml, path] of cases)
		it(`reads ${name} as a list`, () => {
			expect(at(xml, ...path)).toBeDefined();
		});

	it('leaves another namespace’s element alone: an RSS feed’s one atom:link stays one', () => {
		const xml =
			'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><atom:link href="https://a.example/feed"/><item><title>A</title></item></channel></rss>';
		expect(at(xml, 'rss', 'channel', 'atom:link', '@href')).toBe(
			'https://a.example/feed'
		);
		expect(at(xml, 'rss', 'channel', 'item', 0, 'title')).toBe('A');
	});

	it('needs the namespace where the format has one: a feed root of another kind is no Atom feed', () => {
		const xml = '<feed><entry><title>A</title></entry></feed>';
		expect(at(xml, 'feed', 'entry', 'title')).toBe('A');
	});

	it('leaves a document of no known format as written: one element is one object', () => {
		const xml = '<orders><order><id>1</id></order></orders>';
		expect(at(xml, 'orders', 'order', 'id')).toBe(1);
	});
});
