import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Dialog from './Dialog';

// jsdom lays nothing out, so the dialog's box is empty at the origin: any point away from it is
// on the backdrop.
const BACKDROP_POINT = { clientX: 40, clientY: 40 };

function renderDialog(onClose: () => void): HTMLElement {
	render(
		<Dialog title="Renomear" onClose={onClose}>
			<button type="button">Salvar</button>
		</Dialog>,
	);

	return screen.getByRole('dialog', { name: 'Renomear' });
}

describe('Dialog', () => {
	it('asks to close when the backdrop around it is clicked', () => {
		const onClose = vi.fn();
		const dialog = renderDialog(onClose);

		fireEvent.pointerDown(dialog, BACKDROP_POINT);
		fireEvent.click(dialog, BACKDROP_POINT);

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('stays open for a click inside it, a selection dragged out of it, or Enter on a button', () => {
		const onClose = vi.fn();
		const dialog = renderDialog(onClose);
		const save = screen.getByRole('button', { name: 'Salvar' });

		fireEvent.pointerDown(save, BACKDROP_POINT);
		fireEvent.click(save, BACKDROP_POINT);
		fireEvent.pointerDown(save, BACKDROP_POINT);
		fireEvent.click(dialog, BACKDROP_POINT);
		fireEvent.click(dialog, BACKDROP_POINT);

		expect(onClose).not.toHaveBeenCalled();
	});
});
