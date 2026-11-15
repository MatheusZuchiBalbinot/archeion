import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusItem } from './focusItem';

const NODE_ID = 'node-130';
// More frames than the old count allowed, well inside the time it waits now.
const FRAMES_TO_DRAW = 15;
const FRAME_MS = 16;

function itemRow(nodeId: string): HTMLElement {
	const row = document.createElement('div');
	const name = document.createElement('a');

	row.dataset['nodeId'] = nodeId;
	name.dataset['itemName'] = '';
	name.href = '#';
	name.textContent = nodeId;
	row.append(name);

	return row;
}

describe('focusItem', () => {
	afterEach(() => {
		vi.useRealTimers();
		document.body.replaceChildren();
	});

	// A list drawn a window at a time draws the row scrolled to a few frames later, more of them on a
	// slow phone: End must still land on the last item.
	it('focuses an item the list draws only many frames after revealing it', async () => {
		vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'Date'] });

		const container = document.createElement('div');
		const row = itemRow(NODE_ID);
		let frames = 0;

		document.body.append(container);

		function drawLater(): void {
			frames += 1;

			if (frames === FRAMES_TO_DRAW) {
				container.append(row);

				return;
			}

			requestAnimationFrame(drawLater);
		}

		focusItem(container, NODE_ID, () => requestAnimationFrame(drawLater));
		await vi.advanceTimersByTimeAsync(FRAME_MS * (FRAMES_TO_DRAW + 2));

		expect(document.activeElement).toBe(row.querySelector('a'));
	});
});
