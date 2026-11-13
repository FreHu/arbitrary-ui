<script lang="ts">
	import ContactLink from './ContactLink.svelte';
	import { resolve } from '$app/paths';
	import Logo from '@arbitrary-ui/viewer/render/Logo.svelte';
</script>

<footer class="border-t border-line">
	<div
		class="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-8 text-sm text-muted"
	>
		<span class="flex items-center gap-2">
			<Logo class="size-5 rounded" />Arbitrary UI
		</span>
		<a
			class="hover:text-ink"
			href={resolve('/business')}
		>
			For companies
		</a>
		<ContactLink class="hover:text-ink">Contact</ContactLink>
	</div>
</footer>
