// Copies the licence and the build's notices beside the package manifest, before npm pack.
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const app = join(import.meta.dirname, '..');
const root = join(app, '..', '..');

for (const file of [
	'build/index.js',
	'build/client.js',
	'build/export/runtime.js',
	'build/export/runtime.css'
]) {
	if (!existsSync(join(app, file)))
		throw new Error(`${file} is missing: run the build first`);
}
copyFileSync(join(root, 'LICENSE.md'), join(app, 'LICENSE.md'));
copyFileSync(
	join(app, 'build', 'THIRD-PARTY-NOTICES.txt'),
	join(app, 'THIRD-PARTY-NOTICES.txt')
);
