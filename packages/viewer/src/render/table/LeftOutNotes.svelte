<script lang="ts">
	import { settings } from '../context';

	/** Says, above a comparison of files, what they hold that isn't compared: else "no differences" would claim too much. */
	const s = settings();
</script>

{#each s.rulesFrom?.leftOut ?? [] as note (note)}
	<div
		class="au-left-out banner note"
		role="status"
	>
		{note}
	</div>
{/each}
