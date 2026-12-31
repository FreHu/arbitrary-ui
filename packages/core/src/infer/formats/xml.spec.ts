import { describe, expect, it } from 'vitest';
import { matchingKeys, type Path } from '../aui';
import { locate, pathAt } from '../locate';
import { parseResponse } from '../wire';
import { parseXml } from './xml';
import { writtenAt } from '../values/written-digits';

// Mirrors the shape of the RSS 2.0 specification's sample feed (rssboard.org): a channel's fields, then
// items, one of them with no title.
const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Launch Notes</title>
    <link>http://launch.example.org/</link>
    <description>News from the launch pad</description>
    <language>en-us</language>
    <atom:link href="http://launch.example.org/rss" rel="self" type="application/rss+xml"/>
    <ttl>60</ttl>
    <item>
      <title>Engine test passes</title>
      <link>http://launch.example.org/news/1</link>
      <description>The second stage fired for &lt;b&gt;ninety&lt;/b&gt; seconds.</description>
      <pubDate>Tue, 03 Jun 2003 09:39:21 GMT</pubDate>
      <guid isPermaLink="true">http://launch.example.org/news/1</guid>
      <dc:creator>Ann</dc:creator>
    </item>
    <item>
      <description><![CDATA[A <em>short</em> note with no title.]]></description>
      <pubDate>Fri, 30 May 2003 11:06:42 GMT</pubDate>
      <guid isPermaLink="false">news-2</guid>
    </item>
  </channel>
</rss>`;

// Mirrors the shape JUnit's XML report takes as Maven Surefire, Gradle and pytest write it: suites with
// counts and times as attributes, cases that may hold a failure (message attribute, stack trace as
// text), a skip, or nothing.
const JUNIT = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites tests="4" failures="1" time="1.234">
  <testsuite name="orders.CartTest" tests="3" failures="1" errors="0" skipped="1" time="0.912" timestamp="2026-11-10T08:00:00">
    <properties>
      <property name="java.version" value="21.0.2"/>
    </properties>
    <testcase name="addsItem" classname="orders.CartTest" time="0.012"/>
    <testcase name="removesItem" classname="orders.CartTest" time="0.4">
      <failure message="expected 1 but was 2" type="java.lang.AssertionError">java.lang.AssertionError: expected 1 but was 2
	at orders.CartTest.removesItem(CartTest.java:41)</failure>
    </testcase>
    <testcase name="emptiesCart" classname="orders.CartTest" time="0">
      <skipped/>
    </testcase>
  </testsuite>
  <testsuite name="orders.PriceTest" tests="1" failures="0" errors="0" skipped="0" time="0.322">
    <testcase name="roundsHalfUp" classname="orders.PriceTest" time="0.322"/>
  </testsuite>
</testsuites>`;

type Rec = Record<string, unknown>;
const at = (v: unknown, ...keys: (string | number)[]) =>
	keys.reduce<unknown>((o, k) => (o as Rec)[k], v);

describe('parseXml', () => {
	const feed = parseXml(RSS);
	const report = parseXml(JUNIT);

	it('reads a feed: the root as the one key, repeated items as a list', () => {
		const { value } = feed;
		const channel = at(value, 'rss', 'channel') as Rec;
		expect(channel.title).toBe('Launch Notes');
		expect(channel.item).toHaveLength(2);
		expect(at(channel, 'item', 0, 'title')).toBe('Engine test passes');
		expect(at(channel, 'item', 1, 'title')).toBeUndefined();
	});

	it('keeps attributes as @name, text beside them as #text', () => {
		const { value } = feed;
		expect(at(value, 'rss', 'channel', 'item', 0, 'guid')).toEqual({
			'@isPermaLink': true,
			'#text': 'http://launch.example.org/news/1'
		});
		expect(at(value, 'rss', 'channel', 'atom:link')).toEqual({
			'@href': 'http://launch.example.org/rss',
			'@rel': 'self',
			'@type': 'application/rss+xml'
		});
	});

	it('keeps namespace prefixes and declarations as written', () => {
		const rss = at(feed.value, 'rss') as Rec;
		expect(rss['@xmlns:atom']).toBe('http://www.w3.org/2005/Atom');
		expect(at(rss, 'channel', 'item', 0, 'dc:creator')).toBe('Ann');
	});

	it('reads CDATA and escaped markup as text', () => {
		const items = at(feed.value, 'rss', 'channel', 'item') as Rec[];
		expect(items[0].description).toBe(
			'The second stage fired for <b>ninety</b> seconds.'
		);
		expect(items[1].description).toBe('A <em>short</em> note with no title.');
	});

	it('reads numbers and booleans a path at a time, as a CSV column; versions stay text', () => {
		const { value } = feed;
		expect(at(value, 'rss', '@version')).toBe('2.0');
		expect(at(value, 'rss', 'channel', 'ttl')).toBe(60);
		const cases = parseXml(
			'<r><c zip="01234" n="1"/><c zip="12345" n="2.5"/><c zip="23456" n="x"/></r>'
		).value;
		expect(at(cases, 'r', 'c')).toEqual([
			{ '@zip': '01234', '@n': '1' },
			{ '@zip': '12345', '@n': '2.5' },
			{ '@zip': '23456', '@n': 'x' }
		]);
	});

	it('reads a test report: counts as numbers, a failure as message and trace', () => {
		const { value } = report;
		const suites = at(value, 'testsuites', 'testsuite') as Rec[];
		expect(suites[0]['@tests']).toBe(3);
		expect(suites[0]['@time']).toBe(0.912);
		const cases = suites[0].testcase as Rec[];
		expect(cases.map((c) => c['@name'])).toEqual([
			'addsItem',
			'removesItem',
			'emptiesCart'
		]);
		expect(at(cases[1], 'failure', '@message')).toBe('expected 1 but was 2');
		expect(at(cases[1], 'failure', '#text')).toMatch(
			/^java.lang.AssertionError: expected 1 but was 2\n\tat orders/
		);
		expect(cases[2].skipped).toBeNull();
	});

	it('a list somewhere is a list everywhere at that path: the one-case suite too', () => {
		const suites = at(report.value, 'testsuites', 'testsuite') as Rec[];
		expect(suites[1].testcase).toEqual([
			{
				'@name': 'roundsHalfUp',
				'@classname': 'orders.PriceTest',
				'@time': 0.322
			}
		]);
		// The one property isn't repeated anywhere, but a JUnit report's properties are always a list.
		expect(at(suites[0], 'properties', 'property', 0, '@name')).toBe(
			'java.version'
		);
	});

	it('an object somewhere is an object everywhere at that path', () => {
		const { value } = parseXml(
			'<prices><price currency="EUR">12.5</price><price>9</price><price/></prices>'
		);
		expect(at(value, 'prices', 'price')).toEqual([
			{ '@currency': 'EUR', '#text': 12.5 },
			{ '#text': 9 },
			{}
		]);
	});

	it('mixed content: the text runs joined, the elements beside them', () => {
		const { value } = parseXml('<p>Hello <b>you</b> there</p>');
		expect(value).toEqual({ p: { '#text': 'Hello there', b: 'you' } });
	});

	it('comments describe the element below them; in list items, that field in every item', () => {
		const { comments } = parseXml(`<!-- The build -->
<project>
  <!-- Coordinates -->
  <groupId>org.example</groupId>
  <dependencies>
    <dependency>
      <!-- Maven coordinates of the library -->
      <artifactId>a</artifactId>
    </dependency>
    <!-- Only for tests -->
    <dependency><artifactId>b</artifactId></dependency>
  </dependencies>
</project>`);
		expect(comments).toEqual({
			'$.project': { description: 'The build' },
			'$.project.groupId': { description: 'Coordinates' },
			'$.project.dependencies.dependency[*].artifactId': {
				description: 'Maven coordinates of the library'
			},
			'$.project.dependencies.dependency[1]': { description: 'Only for tests' },
			'$.project.dependencies.dependency': { collapsed: false }
		});
	});

	it('opens the sections a JSON document would have in its top two levels: the root costs none', () => {
		expect(feed.comments).toEqual({
			'$.rss.channel["atom:link"]': { collapsed: false },
			'$.rss.channel.item': { collapsed: false }
		});
		// Under a list are a table's cells: nothing is opened there.
		expect(report.comments).toEqual({});
	});

	it('leaves entities no one predefined as written: nothing expands, nothing is fetched', () => {
		const lol = `<?xml version="1.0"?>
<!DOCTYPE lolz [
  <!ENTITY lol "lol">
  <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
  <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">
]>
<lolz>&lol3;</lolz>`;
		expect(parseXml(lol).value).toEqual({ lolz: '&lol3;' });
		const external = `<!DOCTYPE r [<!ENTITY secret SYSTEM "file:///etc/passwd">]><r>&secret;</r>`;
		expect(parseXml(external).value).toEqual({ r: '&secret;' });
		expect(parseXml('<r>&amp; &#169; &nbsp;</r>').value).toEqual({
			r: '& © &nbsp;'
		});
	});

	it('an element named __proto__ is a field, not the prototype', () => {
		const { value } = parseXml(
			'<r><__proto__><polluted>1</polluted></__proto__></r>'
		);
		const r = (value as Rec).r as Rec;
		expect(Object.keys(r)).toEqual(['__proto__']);
		expect(({} as Rec).polluted).toBeUndefined();
		expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
	});

	it('options name attributes and prefixed elements by path, as written in the docs', () => {
		const auiOptions = {
			'$.testsuites.testsuite[].testcase[].@time': { label: 'Seconds' },
			'$.rss.channel["atom:link"]': { hidden: true },
			'$.rss.channel.item[].guid["#text"]': { format: 'link' }
		};
		const keysAt = (path: Path) =>
			matchingKeys(auiOptions, path).map((k) => k.written);
		expect(
			keysAt(['testsuites', 'testsuite', 0, 'testcase', 2, '@time'])
		).toEqual(['$.testsuites.testsuite[].testcase[].@time']);
		expect(keysAt(['rss', 'channel', 'atom:link'])).toEqual([
			'$.rss.channel["atom:link"]'
		]);
		expect(keysAt(['rss', 'channel', 'item', 1, 'guid', '#text'])).toEqual([
			'$.rss.channel.item[].guid["#text"]'
		]);
	});

	it('throws on text that is not well-formed', () => {
		expect(() => parseXml('<a><b></a>')).toThrow();
		expect(() => parseXml('<a>')).toThrow(/unclosed/);
	});
});

describe("OData's Atom feed", () => {
	// An entry's properties as OData v2's Atom writes them: each typed by `m:type`, a null by `m:null`.
	const props = `<m:properties xmlns:m="http://schemas.microsoft.com/ado/2007/08/dataservices/metadata" xmlns:d="http://schemas.microsoft.com/ado/2007/08/dataservices">
  <d:OrderID m:type="Edm.Int32">10248</d:OrderID>
  <d:Serial m:type="Edm.Int64">9007199254740993</d:Serial>
  <d:CustomerID>VINET</d:CustomerID>
  <d:PostalCode>05022</d:PostalCode>
  <d:Freight m:type="Edm.Decimal">32.3800</d:Freight>
  <d:Ratio m:type="Edm.Double">INF</d:Ratio>
  <d:Discontinued m:type="Edm.Boolean">false</d:Discontinued>
  <d:OrderDate m:type="Edm.DateTime">1996-07-04T00:00:00</d:OrderDate>
  <d:DeliveryTime m:type="Edm.Time">PT14H30M00S</d:DeliveryTime>
  <d:Code m:type="Edm.String">007</d:Code>
  <d:ShipRegion m:type="Edm.String" m:null="true" />
  <d:Location m:type="Edm.GeographyPoint"><gml:Point xmlns:gml="http://www.opengis.net/gml"><gml:pos>47.6 -122.3</gml:pos></gml:Point></d:Location>
</m:properties>`;
	const p = parseXml(props).value['m:properties'] as Rec;

	it('reads each property as the value its EDM type says, not as its type and text', () => {
		expect(p).toMatchObject({
			'd:OrderID': 10248,
			'd:Serial': 9007199254740993n,
			'd:CustomerID': 'VINET',
			'd:Freight': 32.38,
			'd:Ratio': 'INF',
			'd:Discontinued': false,
			'd:OrderDate': '1996-07-04T00:00:00',
			'd:Code': '007',
			'd:ShipRegion': null
		});
		// Its type says a string: digits stay as written.
		expect(p['d:Code']).toBe('007');
	});
	it('a decimal keeps the digits the feed wrote', () => {
		expect(writtenAt(p, 'd:Freight')).toBe('32.3800');
	});
	it('Edm.Time is a time of day: v2 and v3 have no duration type', () => {
		expect(p['d:DeliveryTime']).toBe('14:30:00');
	});
	it('a geography, whose elements are its data, stays as they are', () => {
		expect(at(p, 'd:Location', 'gml:Point', 'gml:pos')).toBe('47.6 -122.3');
	});
});

describe('parseResponse', () => {
	it('reads XML by its file name, with no declaration', () => {
		const r = parseResponse(
			'<urlset><url><loc>/a</loc></url></urlset>',
			'sitemap.xml'
		);
		expect(r).toEqual({ value: { urlset: { url: { loc: '/a' } } }, xml: true });
		expect(parseResponse('<feed/>', 'news.atom').xml).toBe(true);
	});

	it('reads a JMeter .jtl as XML or CSV, whichever it is written as', () => {
		const xml = parseResponse(
			'<?xml version="1.0"?><testResults><httpSample t="12" lb="home"/></testResults>',
			'run.jtl'
		);
		expect(xml.xml).toBe(true);
		const csv = parseResponse(
			'timeStamp,elapsed,label,success\n1551783627191,12,home,true\n1551783627300,40,cart,false\n',
			'run.jtl'
		);
		expect(csv.xml).toBeUndefined();
		expect(csv.value).toHaveLength(2);
	});

	it('reads XML by its declaration, whatever the name', () => {
		expect(parseResponse(RSS).xml).toBe(true);
		expect(parseResponse(RSS, 'feed').xml).toBe(true);
		expect(parseResponse(String.fromCharCode(0xfeff) + RSS).xml).toBe(true);
	});

	it('reads well-formed markup with no declaration: an API response', () => {
		const r = parseResponse('<orders><order id="1"/><order id="2"/></orders>');
		expect(r.value).toEqual({
			orders: { order: [{ '@id': 1 }, { '@id': 2 }] }
		});
	});

	it('reads markup whose lines look like key=value pairs as XML, not a log', () => {
		// MSBuild's Directory.Packages.props: an unknown extension, no declaration, and most lines
		// `<PackageVersion Include="…" Version="…" />`, which logfmt would read.
		const items = Array.from(
			{ length: 8 },
			(_, i) =>
				`    <PackageVersion Include="Package${i}" Version="1.0.${i}" />`
		);
		const text = `<Project>\n  <ItemGroup>\n${items.join('\n')}\n  </ItemGroup>\n</Project>\n`;
		const r = parseResponse(text, 'Directory.Packages.props');
		expect(r.xml).toBe(true);
		expect(r.value).toMatchObject({
			Project: {
				ItemGroup: {
					PackageVersion: expect.arrayContaining([
						{ '@Include': 'Package0', '@Version': '1.0.0' }
					])
				}
			}
		});
		// Pasted, with no name: the same.
		expect(parseResponse(text).xml).toBe(true);
	});

	it('hands on the comments as descriptions', () => {
		expect(parseResponse('<!-- Prices --><p>1</p>', 'p.xml').comments).toEqual({
			'$.p': { description: 'Prices' }
		});
	});

	it('an HTML page is not read as XML, nor is a syslog line', () => {
		expect(() =>
			parseResponse('<!DOCTYPE html><html><body><br><p>Hi</body></html>')
		).toThrow();
		expect(
			parseResponse(
				'<34>1 2026-10-27T10:00:00Z web1 su - ID47 - su root failed\n'
					+ '<165>1 2026-10-27T10:00:05Z web1 app 81 - [meta x="1"] started\n'
			).log
		).toBeTruthy();
	});

	it('says what is wrong in XML that breaks off', () => {
		expect(() => parseResponse('<?xml version="1.0"?><a><b>')).toThrow(
			/unclosed/
		);
		expect(() => parseResponse('<orders><order></orders>')).toThrow(
			/close tag/
		);
	});
});

describe('locate and pathAt in XML', () => {
	const text = JUNIT;
	const marker = (s: string) => text.indexOf(s);

	it('finds an element in a list, and an attribute in its tag', () => {
		const range = locate(
			text,
			['testsuites', 'testsuite', 0, 'testcase', 1, 'failure'],
			'xml'
		)!;
		expect(text.slice(range.start, range.end)).toMatch(
			/^<failure message="expected 1 but was 2"[\s\S]*<\/failure>$/
		);
		const attr = locate(text, ['testsuites', 'testsuite', 1, '@name'], 'xml')!;
		expect(text.slice(attr.start, attr.end)).toBe('name="orders.PriceTest"');
	});

	it('a path past what the text has lands on the deepest element it does have', () => {
		const range = locate(
			text,
			['testsuites', 'testsuite', 1, 'testcase', 0, 'computed'],
			'xml'
		)!;
		expect(text.slice(range.start, range.end)).toMatch(
			/^<testcase name="roundsHalfUp"/
		);
	});

	it('names the value under the cursor: an element, or an attribute', () => {
		expect(pathAt(text, marker('emptiesCart'), 'xml')).toEqual([
			'testsuites',
			'testsuite',
			0,
			'testcase',
			2,
			'@name'
		]);
		expect(
			pathAt(text, marker('java.lang.AssertionError: expected'), 'xml')
		).toEqual(['testsuites', 'testsuite', 0, 'testcase', 1, 'failure']);
	});

	it('round-trips: the path at a located range locates that range', () => {
		const path = [
			'testsuites',
			'testsuite',
			0,
			'properties',
			'property',
			0,
			'@value'
		];
		const range = locate(text, path, 'xml')!;
		expect(pathAt(text, range.start, 'xml')).toEqual(path);
	});
});
