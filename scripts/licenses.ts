import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Lists the licenses whose terms let us ship a package inside software sold under our own license: each
 * asks at most for its notice to come along, which THIRD-PARTY-NOTICES.txt does. A copyleft
 * license (GPL, LGPL, MPL, EUPL…) or a non-commercial one would bind what we ship, so a package
 * under one fails the build until someone decides about it.
 */
const ALLOWED = new Set([
	'0BSD',
	'Apache-2.0',
	'BlueOak-1.0.0',
	'BSD-2-Clause',
	'BSD-3-Clause',
	'CC0-1.0',
	'ISC',
	'MIT',
	'OFL-1.1',
	'Unlicense',
	'Zlib'
]);

/** Tells whether an SPDX expression lets us ship: one side of an OR is enough, every side of an AND must pass. */
export function allowed(expression: string): boolean {
	const e = expression.trim().replace(/^\((.*)\)$/, '$1');
	if (/ OR /i.test(e)) return e.split(/ OR /i).some(allowed);
	if (/ AND /i.test(e)) return e.split(/ AND /i).every(allowed);
	return ALLOWED.has(e.replace(/\+$/, ''));
}

export interface Shipped {
	name: string;
	version: string;
	license: string;
	text: string;
}

/**
 * Finds the package a file belongs to: its folder in node_modules (`@scope/name` or `name`), or the
 * folder of code copied into a package's `src/vendor/<name>/`, whose package.json names where it
 * came from and under what license.
 */
function packageDir(file: string): string | undefined {
	const path = file.replace(/\\/g, '/').replace(/^\0/, '').split('?')[0];
	const m =
		/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(path)
		?? /^(.*\/src\/vendor\/[^/]+)\//.exec(path);
	return m?.[1];
}

/**
 * Lists the packages whose own build carries others inside its files, where no module id names them:
 * they ship with it. Not every dependency (Svelte's compiler's never reach the page), only
 * those found in the package's dist (json-p3's says `// node_modules/iregexp-check/…`).
 */
const BUNDLED_INSIDE: Record<string, string[]> = {
	'json-p3': ['iregexp-check']
};

/** Finds the package behind unplugin-icons' virtual modules: `~icons/lucide/search.svelte` is drawn from `@iconify-json/lucide`. */
const iconCollection = (id: string) => /~icons\/([a-z0-9-]+)\//.exec(id)?.[1];

function read(dir: string): Shipped {
	const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
		name: string;
		version: string;
		license?: string | { type: string };
		licenses?: { type: string }[];
	};
	const license =
		typeof pkg.license === 'string'
			? pkg.license
			: (pkg.license?.type
				?? pkg.licenses?.map((l) => l.type).join(' OR ')
				?? '');
	const file = readdirSync(dir).find((f) =>
		/^(licen[cs]e|copying|notice)/i.test(f)
	);
	return {
		name: pkg.name,
		version: pkg.version,
		license,
		text: file ? readFileSync(join(dir, file), 'utf8').trim() : ''
	};
}

/** Builds the npm package URL CycloneDX and vulnerability databases key on: `pkg:npm/%40scope/name@1.0.0`. */
const purl = (p: Shipped) =>
	`pkg:npm/${p.name.replace(/^@/, '%40')}@${encodeURIComponent(p.version)}`;

/**
 * Builds a CycloneDX 1.6 SBOM of what a build ships: our app, under our license, and each package in it.
 * No timestamp or serial number, so an unchanged build writes the same file.
 */
export function cycloneDx(shipped: Shipped[], root: string): string {
	const app = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
		name: string;
		version: string;
		license: string;
	};
	return JSON.stringify(
		{
			bomFormat: 'CycloneDX',
			specVersion: '1.6',
			version: 1,
			metadata: {
				component: {
					type: 'application',
					'bom-ref': app.name,
					name: app.name,
					version: app.version,
					licenses: [{ expression: app.license }]
				}
			},
			components: shipped.map((p) => {
				const [group, name] = p.name.startsWith('@')
					? p.name.split('/')
					: [undefined, p.name];
				return {
					type: 'library',
					'bom-ref': purl(p),
					...(group && { group }),
					name,
					version: p.version,
					purl: purl(p),
					licenses: [{ expression: p.license }]
				};
			}),
			dependencies: [
				{ ref: app.name, dependsOn: shipped.map(purl) },
				...shipped.map((p) => ({ ref: purl(p) }))
			]
		},
		null,
		2
	);
}

/** Matches `@import 'x'` and `@import url("x")` in a stylesheet. */
const CSS_IMPORT = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g;

/**
 * Lists the packages a build put in what it ships, fails the build if one's license isn't on
 * ALLOWED, and writes THIRD-PARTY-NOTICES.txt beside the output with each one's license text,
 * sbom.cdx.json listing them as a CycloneDX SBOM, and LICENSE.md, our own terms. Server-side builds are skipped unless `server` says they ship
 * (VS Code's extension host does; SvelteKit's prerendering doesn't). SvelteKit's service worker,
 * built into the page's folder, names its notices after itself so it doesn't overwrite the page's.
 */
export function shippedLicenses({ server = false } = {}): Plugin {
	const root = join(import.meta.dirname, '..');
	/** Holds, per build, the files reached through stylesheets' @imports, which Vite inlines before any hook sees them. */
	const viaCss = new Map<string, Set<string>>();
	return {
		name: 'shipped-licenses',
		apply: 'build',
		async transform(_, id) {
			const file = id.split('?')[0];
			if (!file.endsWith('.css') || file.includes('/node_modules/')) return;
			const found = viaCss.get(this.environment.name) ?? new Set<string>();
			viaCss.set(this.environment.name, found);
			const follow = async (from: string) => {
				for (const [, spec] of readFileSync(from, 'utf8').matchAll(
					CSS_IMPORT
				)) {
					const r = await this.resolve(spec, from);
					const to = r?.id.split('?')[0];
					if (!to || found.has(to) || !existsSync(to)) continue;
					found.add(to);
					if (to.endsWith('.css')) await follow(to);
				}
			};
			if (existsSync(file)) await follow(file);
		},
		generateBundle(_, bundle) {
			if (this.environment.config.consumer === 'server' && !server) return;
			const dirs = new Set<string>();
			const add = (file: string) => {
				const icons = iconCollection(file);
				const dir = icons
					? join(root, 'node_modules', '@iconify-json', icons)
					: packageDir(file);
				if (dir && existsSync(join(dir, 'package.json'))) dirs.add(dir);
			};
			for (const id of this.getModuleIds()) add(id);
			for (const file of viaCss.get(this.environment.name) ?? []) add(file);
			for (const out of Object.values(bundle))
				if (out.type === 'asset') for (const f of out.originalFileNames) add(f);

			for (const dir of [...dirs])
				for (const inside of BUNDLED_INSIDE[read(dir).name] ?? []) {
					const d = [
						join(dir, 'node_modules', inside),
						join(root, 'node_modules', inside)
					].find((p) => existsSync(join(p, 'package.json')));
					if (!d)
						this.error(
							`${inside}, bundled inside ${read(dir).name}, isn't installed (scripts/licenses.ts BUNDLED_INSIDE).`
						);
					dirs.add(d);
				}

			const shipped = new Map<string, Shipped>();
			for (const dir of dirs) {
				const p = read(dir);
				if (p.name.startsWith('@arbitrary-ui/')) continue;
				shipped.set(`${p.name}@${p.version}`, p);
			}
			const refused = [...shipped.values()].filter((p) => !allowed(p.license));
			if (refused.length)
				this.error(
					`Licenses not allowed in what ships (scripts/licenses.ts): ${refused
						.map((p) => `${p.name}@${p.version} (${p.license || 'none'})`)
						.join(', ')}`
				);

			const sorted = [...shipped.values()].sort((a, b) =>
				a.name.localeCompare(b.name)
			);
			const worker = this.environment.name === 'serviceWorker';
			this.emitFile({
				type: 'asset',
				fileName: worker ? 'sbom.serviceWorker.cdx.json' : 'sbom.cdx.json',
				source: cycloneDx(sorted, root)
			});
			if (sorted.length)
				this.emitFile({
					type: 'asset',
					fileName: worker
						? 'THIRD-PARTY-NOTICES.serviceWorker.txt'
						: 'THIRD-PARTY-NOTICES.txt',
					source: sorted
						.map(
							(p) =>
								`${p.name} ${p.version} (${p.license})\n\n${p.text || `Licensed under ${p.license}.`}`
						)
						.join(`\n\n${'-'.repeat(72)}\n\n`)
				});
			this.emitFile({
				type: 'asset',
				fileName: 'LICENSE.md',
				source: readFileSync(join(root, 'LICENSE.md'), 'utf8')
			});
			if (process.env.LICENSES_VERBOSE)
				console.log(
					`\nshipped packages: ${sorted.map((p) => `${p.name} (${p.license})`).join(', ')}`
				);
		}
	};
}
