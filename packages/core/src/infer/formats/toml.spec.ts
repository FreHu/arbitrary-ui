// TOML files (Cargo.toml, pyproject.toml, Hugo's settings): what they read as, and where a value sits in
// their text for the cursor and Alt+click. Front matter written in TOML is markdown.spec's too.
import { describe, expect, it } from 'vitest';
import { locate, pathAt } from '../locate';
import { markdownLayout, parseMarkdown } from '../markdown';
import { readToml, tomlComments } from './toml';
import { parseResponse } from '../wire';

const cargo = `# The package's own settings.
[package]
name = "shelfwise"
version = "0.4.1"
authors = [
  "Jana Nováková",
  "Petr Malý",
]
"quoted key" = true

[dependencies]
serde = { version = "1.0", features = ["derive"] }
tokio.version = "1.38"

[[bin]]
name = "scan"
path = "src/scan.rs"

[[bin]]
name = "count"

[bin.settings]
fast = true

description = """
Two lines
of text."""
`;

describe('reading TOML', () => {
	it('reads tables, arrays of tables, dotted and quoted keys', () => {
		const value = readToml(cargo);
		expect(value).toMatchObject({
			package: {
				name: 'shelfwise',
				authors: ['Jana Nováková', 'Petr Malý'],
				'quoted key': true
			},
			dependencies: {
				serde: { version: '1.0', features: ['derive'] },
				tokio: { version: '1.38' }
			},
			bin: [
				{ name: 'scan', path: 'src/scan.rs' },
				{ name: 'count', settings: { fast: true } }
			]
		});
	});

	it('keeps dates and times as written, and a big integer exact', () => {
		expect(
			readToml(
				[
					'at = 1979-05-27T07:32:00-08:00',
					'day = 1979-05-27',
					'time = 07:32:00',
					'local = 1979-05-27T07:32:00',
					'big = 9007199254740993',
					'small = 42'
				].join('\n')
			)
		).toEqual({
			at: '1979-05-27T07:32:00-08:00',
			day: '1979-05-27',
			time: '07:32:00',
			local: '1979-05-27T07:32:00',
			big: 9007199254740993n,
			small: 42
		});
	});

	it('keeps a key named __proto__ as a key', () => {
		const value = readToml('"__proto__" = 1');
		expect(Object.keys(value)).toEqual(['__proto__']);
		expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
	});

	it('reads a file by its .toml name; text that only looks like TOML stays text', () => {
		const r = parseResponse(
			'[tool.ruff]\nline-length = 100\n',
			'pyproject.toml'
		);
		expect(r.toml).toBe(true);
		expect(r.value).toEqual({ tool: { ruff: { 'line-length': 100 } } });
		expect(parseResponse('a = 1\n', 'notes.txt').toml).toBeUndefined();
	});

	it("says what's wrong in TOML's own words, line and column", () => {
		expect(() => parseResponse('name = \n', 'Cargo.toml')).toThrow(
			/^Invalid value at line 1, column \d+$/
		);
	});
});

describe('where a value sits in TOML text', () => {
	const at = (path: (string | number)[]) => {
		const r = locate(cargo, path, 'toml');
		return r && cargo.slice(r.start, r.end);
	};

	it('finds a key through its value, a value over several lines whole', () => {
		expect(at(['package', 'name'])).toBe('name = "shelfwise"');
		expect(at(['package', 'authors'])).toBe(
			'authors = [\n  "Jana Nováková",\n  "Petr Malý",\n]'
		);
		expect(at(['package', 'quoted key'])).toBe('"quoted key" = true');
		expect(at(['bin', 1, 'settings', 'description'])).toBe(
			'description = """\nTwo lines\nof text."""'
		);
	});

	it('finds dotted keys, the items of an array of tables, and a table under one', () => {
		expect(at(['dependencies', 'tokio', 'version'])).toBe(
			'tokio.version = "1.38"'
		);
		expect(at(['bin', 0, 'path'])).toBe('path = "src/scan.rs"');
		expect(at(['bin', 1, 'name'])).toBe('name = "count"');
		expect(at(['bin', 1, 'settings', 'fast'])).toBe('fast = true');
		expect(at(['bin', 1])).toBe('[[bin]]');
	});

	it('lands on the deepest part it has: an item inside an inline array', () => {
		expect(at(['dependencies', 'serde', 'features', 0])).toBe(
			'serde = { version = "1.0", features = ["derive"] }'
		);
	});

	it('names the path at an offset: a key, a header, or the table between them', () => {
		const offset = (s: string) => cargo.indexOf(s) + 1;
		expect(pathAt(cargo, offset('version = "0.4.1"'), 'toml')).toEqual([
			'package',
			'version'
		]);
		expect(pathAt(cargo, offset('"Petr'), 'toml')).toEqual([
			'package',
			'authors'
		]);
		expect(pathAt(cargo, offset('[[bin]]\nname = "count"'), 'toml')).toEqual([
			'bin',
			1
		]);
		expect(
			pathAt(cargo, cargo.indexOf('\n\n[dependencies]') + 1, 'toml')
		).toEqual(['package']);
	});
});

describe("a TOML file's comments", () => {
	const text = `# Settings of the whole file: a blank line under it.

# The package's own settings.
[package]
# What it is called on crates.io.
name = "shelfwise" # lower case
url = "https://example.com/#top"   # a # inside the string isn't a comment

# One entry per warehouse.
[[site]]
# Shelving zones.
zones = 4

[[site]]
# Said again in a later item.
zones = 6
`;

	it('describe the key or table under them, and the key they follow on its line', () => {
		expect(tomlComments(text)).toEqual({
			'$.package': { description: "The package's own settings." },
			'$.package.name': {
				description: 'What it is called on crates.io.\nlower case'
			},
			'$.package.url': { description: "a # inside the string isn't a comment" },
			'$.site': { description: 'One entry per warehouse.' },
			'$.site[*].zones': { description: 'Shelving zones.' }
		});
	});

	it('reach the viewer as options, and leave the value without them', () => {
		const r = parseResponse(text, 'Cargo.toml');
		expect(r.comments?.['$.package.name']?.description).toContain('lower case');
		expect(r.value).toMatchObject({
			package: { url: 'https://example.com/#top' }
		});
	});

	it("end a key's place in the text before its comment", () => {
		const r = locate(text, ['package', 'name'], 'toml')!;
		expect(text.slice(r.start, r.end)).toBe('name = "shelfwise"');
	});
});

describe('TOML front matter', () => {
	const page =
		'+++\ntitle = "Stocktake"\ndraft = true\n\n[params]\nzone = "C"\n+++\n\n# Stocktake\n';

	it("reads Hugo's and Zola's +++ front matter as fields", () => {
		expect(parseMarkdown(page).frontMatter).toEqual({
			title: 'Stocktake',
			draft: true,
			params: { zone: 'C' }
		});
		expect(markdownLayout(page).frontMatterFormat).toBe('toml');
	});

	it('finds a field of it in the text, and the field at an offset', () => {
		const r = locate(page, ['frontMatter', 'params', 'zone'], 'markdown')!;
		expect(page.slice(r.start, r.end)).toBe('zone = "C"');
		expect(pathAt(page, page.indexOf('draft') + 1, 'markdown')).toEqual([
			'frontMatter',
			'draft'
		]);
	});

	it('leaves front matter that is no TOML as text', () => {
		const doc = parseMarkdown('+++\nnot = = toml\n+++\n\nText.\n');
		expect(doc.frontMatter).toBe('not = = toml');
	});
});

describe('TOML with no name to say so', () => {
	// A clippy.toml: no table, but a list of inline tables running over lines.
	const clippy = [
		'# Lints the project keeps off.',
		'too-many-arguments-threshold = 10',
		'disallowed-methods = [',
		'    { path = "std::env::var", reason = "read the settings instead" },',
		']',
		''
	].join('\n');

	it('reads as TOML when it has a table or a value running over lines, pasted or named as text', () => {
		for (const name of [undefined, 'notes.txt'])
			for (const text of [
				clippy,
				'name = "x"\n[a]\nb = 1\n',
				'[package]\nname = "x"\n',
				cargo
			]) {
				const r = parseResponse(text, name);
				expect(r.toml, `${name} ${text.slice(0, 20)}`).toBe(true);
			}
		expect(parseResponse(clippy).value).toEqual({
			'too-many-arguments-threshold': 10,
			'disallowed-methods': [
				{ path: 'std::env::var', reason: 'read the settings instead' }
			]
		});
	});

	it('leaves what only looks like it as it was: INI, .env, properties, logfmt, YAML, prose, one assignment', () => {
		const lookalikes = {
			'INI with bare values': '[server]\nhost = example.com\nport = 8080\n',
			'INI with ; comments': '; settings\n[server]\nport = 8080\n',
			'.env': 'FOO="bar"\nBAZ="qux"\n',
			'.env with export': 'export FOO="bar"\n',
			properties: 'app.name=Demo\napp.port=8080\n',
			'properties, spaced': 'app.name = "Demo"\napp.port = 8080\n',
			logfmt:
				'level=info msg="started" port=8080\nlevel=warn msg="slow" ms=900\n',
			YAML: 'name: x\nitems:\n  - 1\n',
			prose: 'Set a = 1 and then b = 2.\n',
			'one assignment': 'x = 1\n',
			'flat keys, no table': 'title = "x"\nport = 8080\n',
			editorconfig: 'root = true\n\n[*]\nindent_style = space\n'
		};
		for (const [what, text] of Object.entries(lookalikes))
			// One that opens with `[` keeps the error of JSON being typed: not TOML either way.
			expect(
				(() => {
					try {
						return parseResponse(text).toml;
					} catch {
						return undefined;
					}
				})(),
				what
			).toBeUndefined();
	});
});
