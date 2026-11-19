/**
 * Runs an in-place radix-2 FFT; `re.length` must be a power of two. Hand-written: a quality check runs a few
 * thousand transforms of 4096 points, well under a second, not worth a shipped dependency.
 */
export function fft(re: Float64Array, im: Float64Array) {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) {
			let t = re[i];
			re[i] = re[j];
			re[j] = t;
			t = im[i];
			im[i] = im[j];
			im[j] = t;
		}
	}
	for (let len = 2; len <= n; len <<= 1) {
		const half = len >> 1;
		const a = (-2 * Math.PI) / len;
		const wr = Math.cos(a);
		const wi = Math.sin(a);
		for (let i = 0; i < n; i += len) {
			let cr = 1;
			let ci = 0;
			for (let k = 0; k < half; k++) {
				const p = i + k;
				const q = p + half;
				const tr = re[q] * cr - im[q] * ci;
				const ti = re[q] * ci + im[q] * cr;
				re[q] = re[p] - tr;
				im[q] = im[p] - ti;
				re[p] += tr;
				im[p] += ti;
				const c = cr * wr - ci * wi;
				ci = cr * wi + ci * wr;
				cr = c;
			}
		}
	}
}
