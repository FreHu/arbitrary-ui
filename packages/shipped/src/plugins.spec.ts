import { describe, expect, it } from 'vitest';
import { shippedCore } from './core';
import { shippedExamples } from './examples';
import { examples } from '@arbitrary-ui/examples';
import { shipped } from './plugins';

describe('the shipped plugins', () => {
	it('are listed alike for hosts with a viewer and without', () => {
		expect(shippedCore.map((p) => p.name)).toEqual(shipped.map((p) => p.name));
		for (const [i, p] of shippedCore.entries())
			expect(p.files, p.name).toBe(shipped[i].files);
	});
	it('give a component to each view their core half names, an icon to each icon it names, and nothing to a name it lacks', () => {
		for (const p of shipped) {
			const views = (p.views ?? []).map((v) => v.name);
			const kinds = (p.values ?? []).map((v) => v.kind);
			const components = Object.keys(p.components ?? {});
			// A view draws only through its component; a kind may show as plain text instead.
			for (const v of views) expect(components, `${p.name}: ${v}`).toContain(v);
			for (const c of components)
				expect([...views, ...kinds], `${p.name}: ${c}`).toContain(c);
			const icons = (p.files ?? []).flatMap((f) =>
				f.together?.icon ? [f.together.icon] : []
			);
			expect(Object.keys(p.icons ?? {}).sort(), p.name).toEqual(
				[...new Set(icons)].sort()
			);
		}
	});

	it('list examples only for plugins they ship', () => {
		const names = shipped.map((p) => p.name);
		for (const name of Object.keys(shippedExamples))
			expect(names, name).toContain(name);
	});

	it('give each example an id of its own among the app’s and every plugin’s, since a link names it by that', () => {
		const all = examples(Object.values(shippedExamples).flat());
		const seen = new Map<string, string>();
		const twice = all.flatMap((e) => {
			const other = seen.get(e.id);
			seen.set(e.id, e.category);
			return other ? [`${e.id}: ${other} and ${e.category}`] : [];
		});
		expect(twice).toEqual([]);
	});
});

describe('the options schema with the shipped plugins', () => {
	it('explains every format and view it offers, each on its own', async () => {
		const { auiSchema } = await import('./aui-schema');
		const { format, view } = auiSchema().additionalProperties
			.properties as Record<
			string,
			{ enum: string[]; markdownEnumDescriptions: string[] }
		>;
		for (const option of [format, view])
			option.enum.forEach((v, i) =>
				expect(option.markdownEnumDescriptions[i], String(v)).toBeTruthy()
			);
	});
});
