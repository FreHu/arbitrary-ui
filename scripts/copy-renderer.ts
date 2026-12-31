/**
 * Puts the code an exported page carries into an app's build, for a host whose preview exports pages:
 * `runtime.js` and `runtime.css` without the fonts text is drawn in (its pages use the reader's own), with
 * the notices and the SBOM of what they ship. `npm run build:export` builds them first.
 *
 *   node scripts/copy-renderer.ts <folder to write into>
 */
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';
import { RUNTIME_FILES } from '../apps/web/src/export/runtime-files.ts';
import { withoutFonts } from '../packages/viewer/src/export/fonts.ts';
import { repoRoot } from './lib/run.ts';

const built = join(repoRoot, 'apps', 'web', 'static', 'export');
const [to] = process.argv.slice(2);
if (!to) throw new Error('Name the folder to write into');
const out = resolve(to);

for (const f of Object.values(RUNTIME_FILES))
	if (!existsSync(join(built, f)))
		throw new Error(`${f} is missing: run npm run build:export first.`);
mkdirSync(out, { recursive: true });
for (const f of [RUNTIME_FILES.js, 'THIRD-PARTY-NOTICES.txt', 'sbom.cdx.json'])
	copyFileSync(join(built, f), join(out, f));
writeFileSync(
	join(out, RUNTIME_FILES.css),
	withoutFonts(readFileSync(join(built, RUNTIME_FILES.css), 'utf8'))
);
