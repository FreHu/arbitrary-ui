/** Holds whole numbers up to 2^32, one after another, in 4 bytes each: a plain list takes several times that. */
export class Numbers {
	#held = new Uint32Array(16);
	length = 0;
	push(n: number) {
		if (this.length === this.#held.length) {
			const grown = new Uint32Array(this.length * 2);
			grown.set(this.#held);
			this.#held = grown;
		}
		this.#held[this.length++] = n;
	}
	get(i: number) {
		return this.#held[i];
	}
	/** Gives the numbers held so far, as they lie in memory: not to keep while more are added. */
	get items() {
		return this.#held.subarray(0, this.length);
	}
}
