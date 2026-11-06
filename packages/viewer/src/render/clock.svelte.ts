import { createSubscriber } from 'svelte/reactivity';

/**
 * Read where a value shows text that goes stale ("3 days ago"): whatever read it runs again
 * each minute. The timer runs only while something shown reads it, so a page without such
 * text never ticks, and a tick redoes those values, not the tables around them.
 */
export const everyMinute = createSubscriber((update) => {
	const timer = setInterval(update, 60_000);
	return () => clearInterval(timer);
});
