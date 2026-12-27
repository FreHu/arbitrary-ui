<script lang="ts">
	import type { ValueProps } from '@arbitrary-ui/viewer/plugins';
	import { settings } from '@arbitrary-ui/viewer/render/context';
	import { FileBeside } from '@arbitrary-ui/viewer/render/file-beside.svelte.ts';
	import { formatBytes } from '@arbitrary-ui/core/infer/values/bytes-and-rates';
	import { reasonOf } from '@arbitrary-ui/core/infer/guards';
	import type { PdfFormatted } from '../core';
	import { t } from '../i18n/index';
	import { frameEnvironment, framesPdf, refusesBlobFrame } from './frames-here';

	/**
	 * Shows a PDF from the opened folder in the browser's own viewer, framed from a `blob:` address,
	 * with a link that opens it in a new tab. Where the page can't frame it, the link with the file's
	 * name and size. In a table cell, its path only.
	 */
	let { f, clamp }: ValueProps = $props();
	const data = $derived((f as PdfFormatted).data);

	const s = settings();
	// Typed whatever the host gave: the frame shows it by its type (FileBeside).
	const file = new FileBeside(
		s,
		() => (clamp ? undefined : data.src),
		'application/pdf'
	);
	const name = $derived(data.src.split('/').at(-1) ?? data.src);
	const size = $derived(formatBytes(data.size, s.format.locale));

	/** Holds whether a policy refused the frame once shown: the view falls back to the link. */
	let refused = $state(false);
	const frames = $derived(!refused && framesPdf(frameEnvironment()));

	/** Watches for the page's policy refusing the frame, which the frame itself never says. */
	const watchPolicy = (frame: HTMLIFrameElement) => {
		const doc = frame.ownerDocument;
		const onViolation = (e: SecurityPolicyViolationEvent) => {
			if (refusesBlobFrame(e)) refused = true;
		};
		doc.addEventListener('securitypolicyviolation', onViolation);
		return () =>
			doc.removeEventListener('securitypolicyviolation', onViolation);
	};
</script>

{#if clamp}
	<span class="au-pdf-path">{f.text}</span>
{:else}
	<div class="au-pdf">
		{#if file.failed}
			<p class="note">
				{t('pdf.readFailed', { path: data.src, reason: reasonOf(file.failed) })}
			</p>
		{:else if file.missing}
			<p class="note">{t('pdf.missing', { path: data.src })}</p>
		{:else if file.url}
			<p class="open">
				<!-- eslint-disable svelte/no-navigation-without-resolve -- a blob: address of the opened file, never an app route -->
				<a
					class="link"
					href={file.url}
					target="_blank"
					rel="noopener"
				>
					{t('pdf.openInNewTab')}
				</a>
				{#if !frames}
					<span class="what">{t('pdf.nameAndSize', { name, size })}</span>
				{/if}
			</p>
			{#if frames}
				<!-- No sandbox attribute: Chrome blocks its PDF viewer in any sandboxed frame. -->
				<iframe
					src={file.url}
					title={name}
					{@attach watchPolicy}
				></iframe>
			{:else}
				<p class="note">{t('pdf.cantShowHere')}</p>
			{/if}
		{/if}
	</div>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.au-pdf {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
		}
		.open {
			margin: 0;
			display: flex;
			gap: 0.75rem;
			align-items: baseline;
		}
		.what {
			color: var(--color-muted);
		}
		iframe {
			width: 100%;
			height: 80vh;
			min-height: 24rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius, 4px);
			background-color: var(--color-surface);
		}
		.note {
			margin: 0;
			color: var(--color-muted);
		}
	}
</style>
