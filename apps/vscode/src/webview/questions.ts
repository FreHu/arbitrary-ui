// Asks the extension something and waits for its answer: a message goes out with an id, and the answer
// comes back with the same one.

/** Holds the questions of one kind that wait for their answer. */
export class Questions<T> {
	#asked = 0;
	readonly #waiting = new Map<number, (answer: T) => void>();

	/** Sends a question by the id `send` is given, and waits for its answer. */
	ask(send: (id: number) => void): Promise<T> {
		return new Promise((answer) => {
			const id = ++this.#asked;
			this.#waiting.set(id, answer);
			send(id);
		});
	}

	/** Gives the question `id` its answer. */
	answer(id: number, answer: T) {
		this.#waiting.get(id)?.(answer);
		this.#waiting.delete(id);
	}
}
