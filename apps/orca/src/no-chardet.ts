// Stands in for chardet (vite.config.ts, and DeepSeek Harness's host half): it guesses the encoding of text that
// isn't UTF-8. Orca gives the editor its text files decoded, and DeepSeek Harness refuses others. Guessing nothing makes decodeBytes read them as UTF-8.
export const analyse = (): {
	name: string;
	confidence: number;
	lang?: string;
}[] => [];
