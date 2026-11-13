<script lang="ts">
	// The site's pages' header: the name home, their sections, and the way into the app.
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';

	export interface SiteLink {
		route: '/' | '/business';
		/** A section on that page. */
		hash?: string;
		label: string;
	}

	let { links }: { links: SiteLink[] } = $props();
</script>

<header
	class="sticky top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur"
>
	<nav
		class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3"
		aria-label="Sections"
	>
		<a
			href={resolve('/')}
			class="flex items-center gap-2 font-semibold"
		>
			<Logo class="size-7 rounded-md" />Arbitrary UI
		</a>
		<div class="hidden gap-5 text-sm text-muted sm:flex">
			{#each links as l (l.label)}
				<a
					class="hover:text-ink"
					href="{resolve(l.route)}{l.hash ? `#${l.hash}` : ''}"
				>
					{l.label}
				</a>
			{/each}
		</div>
		<a
			href={resolve('/app')}
			class="ml-auto rounded-md bg-accent-solid px-3 py-1.5 text-sm font-medium text-on-accent"
		>
			Open the app
		</a>
	</nav>
</header>
