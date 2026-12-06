// Developer pages, on the dev server only: /dev/formula tries the formula box. Nothing links here,
// so prerendering never finds the route, and vite.config.ts lets that pass for /dev/: a build
// writes no page for it. Prerenderable, so the static adapter doesn't count it as needing a server.
import { error } from '@sveltejs/kit';

export const prerender = true;

export function load({ params }: { params: { lab: string } }) {
	if (!import.meta.env.DEV || params.lab !== 'formula')
		error(404, 'Not found');
}
