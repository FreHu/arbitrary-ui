/**
 * Writes each UI catalog's JSON from its YAML source, in every package that has catalogs
 * (packages/<name>/src/i18n: core's, a plugin's): en.yaml → en.json. The app and its types read
 * the JSON, and message-args.ts the arguments each English message takes; translators edit the
 * YAML. Run with `npm run i18n`; each package's i18n spec fails while a JSON file is behind its YAML.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { messageArgsModule } from '../packages/core/src/i18n/arguments.ts';
import { catalogFromYaml } from '../packages/core/src/i18n/catalog-yaml.ts';
import { repoRoot } from './lib/run.ts';

const PACKAGES = join(repoRoot, 'packages');
const dirs = readdirSync(PACKAGES)
	.map((p) => join(PACKAGES, p, 'src', 'i18n'))
	.filter((d) => existsSync(join(d, 'en.yaml')));

let failed = false;
for (const dir of dirs)
	for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
		const { messages, errors } = catalogFromYaml(
			readFileSync(join(dir, file), 'utf8')
		);
		if (errors.length) {
			failed = true;
			for (const e of errors) console.error(`${join(dir, file)}: ${e}`);
			continue;
		}
		const json = file.replace(/\.yaml$/, '.json');
		writeFileSync(join(dir, json), `${JSON.stringify(messages, null, '\t')}\n`);
		console.log(`wrote ${join(dir, json)}`);
		if (file === 'en.yaml') {
			writeFileSync(join(dir, 'message-args.ts'), messageArgsModule(messages));
			console.log(`wrote ${join(dir, 'message-args.ts')}`);
		}
	}
if (failed) process.exitCode = 1;
