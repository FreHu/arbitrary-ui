/**
 * Writes each UI catalog's JSON from its YAML source: packages/core/src/i18n/en.yaml → en.json.
 * The app and its types read the JSON, and message-args.ts the arguments each English message
 * takes; translators edit the YAML. Run with `npm run i18n`;
 * i18n.spec.ts fails while a JSON file is behind its YAML.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { messageArgsModule } from '../packages/core/src/i18n/arguments.ts';
import { catalogFromYaml } from '../packages/core/src/i18n/source.ts';

const DIR = join(import.meta.dirname, '..', 'packages', 'core', 'src', 'i18n');

let failed = false;
for (const file of readdirSync(DIR).filter((f) => f.endsWith('.yaml'))) {
	const { messages, errors } = catalogFromYaml(
		readFileSync(join(DIR, file), 'utf8')
	);
	if (errors.length) {
		failed = true;
		for (const e of errors) console.error(`${file}: ${e}`);
		continue;
	}
	const json = file.replace(/\.yaml$/, '.json');
	writeFileSync(join(DIR, json), `${JSON.stringify(messages, null, '\t')}\n`);
	console.log(`wrote ${json}`);
	if (file === 'en.yaml') {
		writeFileSync(join(DIR, 'message-args.ts'), messageArgsModule(messages));
		console.log('wrote message-args.ts');
	}
}
if (failed) process.exitCode = 1;
