<script lang="ts">
	import { t } from '../i18n/index';
	import type { Verdict } from '../infer/quality';

	/** Shows a quality verdict as a short tag in its colour: as claimed, doubtful, not as claimed. */
	let { level }: { level: Verdict['level'] } = $props();
</script>

<span class={['au-quality-badge badge', level]}>
	{t(`music.quality.${level}`)}
</span>

<style>
	@layer reset, base, components;
	@layer components {
		.badge {
			flex-shrink: 0;
			white-space: nowrap;
			&.good {
				background-color: var(--color-good-tint);
				color: var(--color-good-ink);
			}
			&.doubtful {
				background-color: var(--color-warn-tint);
				color: var(--color-warn-ink);
			}
			&.bad {
				background-color: var(--color-bad-tint);
				color: var(--color-bad-ink);
			}
		}
	}
</style>
