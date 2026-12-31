/**
 * Runs `npm run package:vscode`: builds the VS Code extension and packs it into
 * apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix, as the extension `frehu.arbitrary-ui`.
 *
 * The workspace package is `arbitrary-ui-vscode`, because the command line's npm package holds the
 * name `arbitrary-ui` and two workspace packages can't share one. vsce takes the extension's ID from
 * `name`, so this packs a staged copy whose package.json says `arbitrary-ui`. The ID is permanent
 * on the Marketplace and Open VSX: don't change PUBLISHED_NAME.
 *
 * The VSIX's files are .vscodeignore's: the build, the manifest and its words, the README with its
 * images, the icon, and the root's CHANGELOG.md and LICENSE.md.
 *
 * The README's images link to the site, which serves the same files at /vscode/media/: the
 * Marketplace shows a README's images only from an https address, not from the VSIX, and VS Code
 * shows the Marketplace's copy. The rewrite also has vsce refuse SVG images and http ones.
 */
import {
	copyFileSync,
	cpSync,
	mkdirSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { join } from 'node:path';
import { SITE } from '../packages/core/src/site.ts';
import { repoRoot, runOrExit } from './lib/run.ts';

const PUBLISHED_NAME = 'arbitrary-ui';

const app = join(repoRoot, 'apps', 'vscode');
const out = join(app, 'vsix');
const stage = join(out, 'stage');

// The host's build writes beside the webview's without emptying the folder: what an earlier version left
// there would be packed too.
rmSync(join(app, 'build'), { recursive: true, force: true });
runOrExit('npm run build', app);

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
for (const dir of ['build', 'l10n', 'media'])
	cpSync(join(app, dir), join(stage, dir), { recursive: true });
for (const f of readdirSync(app).filter(
	(f) =>
		/^package\.nls.*\.json$/.test(f)
		|| f === 'README.md'
		|| f === 'icon.png'
		|| f === '.vscodeignore'
))
	copyFileSync(join(app, f), join(stage, f));
copyFileSync(join(repoRoot, 'CHANGELOG.md'), join(stage, 'CHANGELOG.md'));
copyFileSync(join(repoRoot, 'LICENSE.md'), join(stage, 'LICENSE.md'));

// The published name; no scripts (vsce would run vscode:prepublish, a build, in the copy) and no
// devDependencies (the workspace packages are bundled into build/).
const manifest = JSON.parse(
	readFileSync(join(app, 'package.json'), 'utf8')
) as Record<string, unknown> & { version: string };
delete manifest.scripts;
delete manifest.devDependencies;
manifest.name = PUBLISHED_NAME;
writeFileSync(
	join(stage, 'package.json'),
	`${JSON.stringify(manifest, null, '\t')}\n`
);

const vsix = join(out, `arbitrary-ui-vscode-${manifest.version}.vsix`);
runOrExit(
	`npx vsce package --no-dependencies --baseImagesUrl ${SITE}vscode/ --allow-missing-repository --out "${vsix}"`,
	stage
);
rmSync(stage, { recursive: true, force: true });
