<script lang="ts">
	// Shows the site's pages' header: the name home, their sections, the source on GitHub, and the way
	// into the app.
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
	import IconGithub from '~icons/lucide/github';
	import ColorSchemeToggle from './ColorSchemeToggle.svelte';

	export interface SiteLink {
		route: '/' | '/business';
		/** Names a section on that page. */
		hash?: string;
		label: string;
	}

	let { links }: { links: SiteLink[] } = $props();
</script>

<header class="header">
	<nav
		class="nav"
		aria-label="Sections"
	>
		<a
			href={resolve('/')}
			class="home"
		>
			<Logo class="logo" />Arbitrary UI
		</a>
		<div class="sections">
			{#each links as l (l.label)}
				<a
					class="section"
					href="{resolve(l.route)}{l.hash ? `#${l.hash}` : ''}"
				>
					{l.label}
				</a>
			{/each}
		</div>
		<div class="end">
			<a
				class="source"
				href="https://github.com/FreHu/arbitrary-ui"
				aria-label="Source on GitHub"
				title="Source on GitHub"
			>
				<IconGithub class="icon" />
			</a>
			<ColorSchemeToggle />
			<a
				href={resolve('/app')}
				class="primary-button open"
			>
				Open the app
			</a>
		</div>
	</nav>
</header>

<style>
	@layer reset, base, components;
	@layer components {
		.header {
			position: sticky;
			top: 0;
			z-index: 10;
			border-bottom: 1px solid var(--color-line);
			background-color: color-mix(
				in oklab,
				var(--color-canvas) 90%,
				transparent
			);
			-webkit-backdrop-filter: blur(8px);
			backdrop-filter: blur(8px);
		}
		.nav {
			display: flex;
			align-items: center;
			gap: 1.5rem;
			margin-inline: auto;
			max-width: 72rem;
			padding: 0.75rem 1rem;
		}
		.home {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			font-weight: 600;
		}
		.home :global(.logo) {
			width: 1.75rem;
			height: 1.75rem;
			border-radius: var(--radius-md);
		}
		.sections {
			display: none;
			gap: 1.25rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
			/* Wide enough for the business page's five links on one line with the name and button. */
			@media (width >= 52rem) {
				display: flex;
			}
		}
		.home,
		.section,
		.open {
			white-space: nowrap;
		}
		.section {
			transition: color 150ms;
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
		.end {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			margin-left: auto;
		}
		/* Sized and colored as the color scheme toggle beside it. */
		.source {
			display: grid;
			place-items: center;
			width: 2.25rem;
			height: 2.25rem;
			border-radius: var(--radius-md);
			color: var(--color-muted);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
		}
		.source :global(.icon) {
			width: 1.25rem;
			height: 1.25rem;
		}
		.open {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
