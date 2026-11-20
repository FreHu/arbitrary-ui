// Stands in for `$app/paths` in the browser specs, which run without SvelteKit (vitest.config.ts
// aliases it): the app has no base path, so a route is its own address.
export const resolve = (route: string): string => route;
