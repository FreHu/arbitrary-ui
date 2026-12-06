// Refuses regular expressions that can backtrack for ever. A formula's `matches()` runs on the browser's
// backtracking engine, synchronously, once per item; a time budget checked between items can't stop
// one value that takes minutes. So a pattern is checked when the formula is read, by its shape: the
// patterns that backtrack exponentially repeat a group that itself repeats or holds alternatives,
// `(a+)+` or `(a|ab)*`, or use a backreference.

/** Tells whether a quantifier starts at `i`, and whether it lets its atom repeat more than once. */
function quantifierAt(
	p: string,
	i: number
): { length: number; repeats: boolean } | undefined {
	const c = p[i];
	let length: number;
	let repeats: boolean;
	if (c === '*' || c === '+') {
		length = 1;
		repeats = true;
	} else if (c === '?') {
		length = 1;
		repeats = false;
	} else if (c === '{') {
		const m = /^\{(\d*)(,(\d*))?\}/.exec(p.slice(i));
		if (!m) return undefined;
		length = m[0].length;
		// `{n}` repeats n times, `{n,}` without end, `{n,m}` up to m times.
		let max = Number(m[1]);
		if (m[2] !== undefined) max = m[3] === '' ? Infinity : Number(m[3]);
		repeats = max > 1;
	} else return undefined;
	// A lazy or possessive mark belongs to the quantifier.
	if (p[i + length] === '?') length++;
	return { length, repeats };
}

/** Says why a pattern could backtrack for ever, or returns undefined for one that can't. */
export function riskyPattern(
	p: string
): 'nested_repeat' | 'backreference' | undefined {
	// Each open group: whether something inside it repeats, or it holds alternatives.
	const groups: { repeats: boolean; alternates: boolean }[] = [];
	for (let i = 0; i < p.length; i++) {
		const c = p[i];
		const atomEnds = () => {
			const q = quantifierAt(p, i + 1);
			if (!q) return;
			i += q.length;
			if (q.repeats && groups.length) groups[groups.length - 1].repeats = true;
		};
		if (c === '\\') {
			if (/[1-9k]/.test(p[i + 1] ?? '')) return 'backreference';
			i++;
			atomEnds();
			continue;
		}
		if (c === '[') {
			// A class is one atom: skip to its end, minding escapes.
			for (i++; i < p.length && p[i] !== ']'; i++) if (p[i] === '\\') i++;
			atomEnds();
			continue;
		}
		if (c === '(') {
			groups.push({ repeats: false, alternates: false });
			continue;
		}
		if (c === '|') {
			if (groups.length) groups[groups.length - 1].alternates = true;
			continue;
		}
		if (c === ')') {
			const lastGroup = groups.pop();
			const q = quantifierAt(p, i + 1);
			if (!q) {
				// What repeated inside still repeats inside the group around it.
				if (lastGroup?.repeats && groups.length)
					groups[groups.length - 1].repeats = true;
				continue;
			}
			i += q.length;
			if (q.repeats && (lastGroup?.repeats || lastGroup?.alternates))
				return 'nested_repeat';
			if (groups.length && (q.repeats || lastGroup?.repeats))
				groups[groups.length - 1].repeats = true;
			continue;
		}
		atomEnds();
	}
	return undefined;
}
