<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import PlacesStrip from '../PlacesStrip.svelte';

	/** Shows a strip above a markdown file shown as its text: laying it out took too long (markdownCheck). */
</script>

<PlacesStrip
	kind="markdown-as-text"
	intro={t('document.markdownAsText')}
	places={[]}
	revealTitle=""
/>
