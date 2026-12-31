// Every host takes its styles from one stylesheet. A plugin missing from it works, but its components
// show unstyled, which no spec of the plugin's own notices.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { repoRoot } from '../lib/run.ts';

const shipped = path.join(repoRoot, 'packages/shipped');
const NOT_PLUGINS = ['core', 'viewer'];

it('the stylesheet of every host has each shipped plugin’s', () => {
	const { dependencies } = JSON.parse(
		readFileSync(path.join(shipped, 'package.json'), 'utf8')
	) as { dependencies: Record<string, string> };
	const styled = Object.keys(dependencies)
		.map((name) => name.replace('@arbitrary-ui/', ''))
		.filter((name) => !NOT_PLUGINS.includes(name))
		.filter((name) =>
			existsSync(path.join(repoRoot, 'packages', name, 'src/styles.css'))
		);
	const layout = readFileSync(path.join(shipped, 'src/layout.css'), 'utf8');
	const imported = [
		...layout.matchAll(/^@import '@arbitrary-ui\/([\w-]+)\/styles\.css'/gm)
	].map(([, name]) => name);
	expect(styled).not.toEqual([]);
	expect(imported.sort()).toEqual(styled.sort());
});
