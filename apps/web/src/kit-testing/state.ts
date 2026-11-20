// Stands in for `$app/state` in the browser specs, which run without SvelteKit (vitest.config.ts
// aliases it).
export const page: { state: App.PageState } = { state: {} };
