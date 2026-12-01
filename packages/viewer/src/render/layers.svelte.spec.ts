// A component's own <style> lands in @layer components: over the reset, under a
// file's own CSS, whichever stylesheet the page met first. The component is imported before the
// stylesheet on purpose, as a host's entry may do.
import { afterEach, describe, expect, it } from 'vitest';
import { mount, unmount } from 'svelte';
import ChartCloseButton from './charts/ChartCloseButton.svelte';
import './layout.css';

let cleanup: (() => void)[] = [];
afterEach(() => {
	cleanup.forEach((f) => f());
	cleanup = [];
});

function button(css = '') {
	const target = document.createElement('div');
	target.className = 'au-root';
	document.body.append(target);
	const style = document.createElement('style');
	style.textContent = css;
	document.head.append(style);
	const app = mount(ChartCloseButton, {
		target,
		props: { title: 'Prices', onclose: () => {} }
	});
	cleanup.push(() => {
		unmount(app);
		target.remove();
		style.remove();
	});
	return target.querySelector('button')!;
}

describe('cascade layers', () => {
	it('put a component’s own rules over the reset', () => {
		const style = getComputedStyle(button());
		expect(style.paddingLeft).toBe('6px');
		expect(style.borderRadius).toBe('4px');
		expect(getComputedStyle(button().querySelector('svg')!).width).toBe('14px');
	});

	it('put a file’s own CSS over a component’s', () => {
		const el = button('.au-root button { padding-left: 20px; }');
		expect(getComputedStyle(el).paddingLeft).toBe('20px');
	});
});
