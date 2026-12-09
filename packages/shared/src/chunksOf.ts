/** In order, in runs of at most `size`: a long list sent in the parts its receiver accepts. */
export function chunksOf<T>(items: ReadonlyArray<T>, size: number): ReadonlyArray<ReadonlyArray<T>> {
	const chunks: Array<ReadonlyArray<T>> = [];

	for (let start = 0; start < items.length; start += size) {
		chunks.push(items.slice(start, start + size));
	}

	return chunks;
}
