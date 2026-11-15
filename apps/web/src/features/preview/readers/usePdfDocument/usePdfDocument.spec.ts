import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { usePdfDocument } from './usePdfDocument';

// The reader's code fails to arrive, as it does offline or after a deploy removed the old chunk.
vi.mock('./pdfViewerModule', () => {
	throw new TypeError('Failed to fetch dynamically imported module: /assets/pdfViewerModule-1a2b.js');
});

describe('usePdfDocument', () => {
	it('says the reader did not load, not that the file is damaged, when its code does not arrive', async () => {
		const bytes = new Uint8Array([1, 2, 3]);
		const { result } = renderHook(() => usePdfDocument(bytes));

		await waitFor(() => expect(result.current.status).not.toBe('loading'));

		expect(result.current.status).toBe('unavailable');
	});
});
