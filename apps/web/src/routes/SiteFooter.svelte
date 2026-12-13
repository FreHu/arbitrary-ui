<script lang="ts">
	import ContactLink from './ContactLink.svelte';
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
</script>

<footer class="footer">
	<div class="row">
		<a
			class="name footer-link"
			href={resolve('/')}
		>
			<Logo class="logo" />Arbitrary UI
		</a>
		<a
			class="footer-link"
			href={resolve('/business')}
		>
			For companies
		</a>
		<a
			class="footer-link"
			href="https://github.com/FreHu/arbitrary-ui"
		>
			GitHub
		</a>
		<ContactLink class="footer-link">Contact</ContactLink>
		<a
			class="footer-link"
			href={resolve('/privacy')}
		>
			Privacy
		</a>
	</div>
</footer>

<style>
	@layer reset, base, components;
	@layer components {
		.footer {
			border-top: 1px solid var(--color-line);
		}
		.row {
			display: flex;
			flex-wrap: wrap;
			gap: 1rem;
			margin-inline: auto;
			max-width: 72rem;
			padding: 2rem 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.name {
			display: flex;
			align-items: center;
			gap: 0.5rem;
		}
		.name :global(.logo) {
			width: 1.25rem;
			height: 1.25rem;
			border-radius: var(--radius-sm);
		}
		/* ContactLink's element is its own: reached by the class given to it. */
		.row :global(.footer-link) {
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
	}
</style>
