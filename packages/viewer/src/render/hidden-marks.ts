// Marks characters a reader can't see or tell apart (core's hidden-chars.ts finds them): what a mark
// says, for the hiddenText snippet (HiddenText.svelte) and for HTML the viewer shows as it is
// (markdown, colored code). Looks in hooks.css, on the classes below.
import {
	markHidden,
	type Marked
} from '@arbitrary-ui/core/infer/values/hidden-chars';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { addTooltip } from './tooltip.svelte.ts';

const KEYS = {
	direction: 'value.hiddenDirection',
	invisible: 'value.hiddenInvisible',
	space: 'value.hiddenSpace',
	control: 'value.hiddenControl'
} as const;

/** Says what a marked character is, for its tooltip. */
export function tipOf(m: Marked): string {
	if (m.kind === 'tag') return t('value.hiddenTag', { text: m.hidden });
	if (m.kind === 'lookalike')
		return t('value.lookalike', {
			code: m.code,
			script: m.script,
			among: m.among
		});
	return t(KEYS[m.kind], { name: m.name, code: m.code });
}

/** Gives the short name a badge shows: a tag run's is "TAG", whatever it spells. */
export function badgeOf(m: Marked): string {
	if (m.kind === 'tag') return 'TAG';
	return 'abbr' in m ? m.abbr : '';
}

/** Builds the mark the hiddenText snippet writes, for HTML put on the page as a string. */
function markElement(doc: Document, m: Marked): HTMLElement {
	const mark = doc.createElement('mark');
	mark.title = tipOf(m);
	if (m.kind === 'lookalike' || m.kind === 'space') {
		mark.className = m.kind === 'space' ? 'au-odd-space' : 'au-lookalike';
		mark.textContent = m.text;
		return mark;
	}
	mark.className = 'au-hidden-char';
	mark.dataset.abbr = badgeOf(m);
	mark.setAttribute('aria-label', badgeOf(m));
	const held = doc.createElement('span');
	held.textContent = m.text;
	mark.append(held);
	return mark;
}

/**
 * Marks the hidden characters in the text of `html` (not in its tags or attributes), or returns it as
 * it is when it has none: the answer for almost every page, after one test over the string. Parsed in
 * a template, which loads nothing.
 */
export function markHiddenHtml(html: string): string {
	if (!markHidden(html)) return html;
	const template = document.createElement('template');
	template.innerHTML = html;
	const walker = document.createTreeWalker(
		template.content,
		NodeFilter.SHOW_TEXT
	);
	const texts: Text[] = [];
	for (let n = walker.nextNode(); n; n = walker.nextNode())
		texts.push(n as Text);
	let changed = false;
	for (const text of texts) {
		const runs = markHidden(text.data);
		if (!runs) continue;
		changed = true;
		text.replaceWith(
			...runs.map((r) =>
				typeof r === 'string' ? r : markElement(template.ownerDocument, r)
			)
		);
	}
	return changed ? template.innerHTML : html;
}

/**
 * Gives the marks in HTML markHiddenHtml wrote the viewer's tooltips, in place of their `title`;
 * for an attachment on the element the HTML is in, rerun when the HTML changes.
 */
export function markTips(node: HTMLElement) {
	const tips = [
		...node.querySelectorAll<HTMLElement>(
			'mark.au-hidden-char[title], mark.au-odd-space[title], mark.au-lookalike[title]'
		)
	].map((mark) => addTooltip(mark, mark.title));
	return () => {
		for (const tip of tips) tip.destroy();
	};
}
