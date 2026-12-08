/**
 * The items in runs of at most `size`, in order: a long list written as statements the database
 * accepts.
 */
export function chunksOf<T>(items: ReadonlyArray<T>, size: number): ReadonlyArray<ReadonlyArray<T>> {
	const chunks: Array<ReadonlyArray<T>> = [];

	for (let start = 0; start < items.length; start += size) {
		chunks.push(items.slice(start, start + size));
	}

	return chunks;
}
