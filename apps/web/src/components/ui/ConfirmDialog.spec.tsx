import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import i18n from 'i18next';
import { describe, expect, it, vi } from 'vitest';

import ConfirmDialog from './ConfirmDialog';

const TITLE = 'Revogar este link?';
const CONFIRM = 'Revogar link';

function renderConfirm(onConfirm: () => Promise<void> | void, onClose: () => void = vi.fn()): void {
	render(
		<ConfirmDialog title={TITLE} confirmLabel={CONFIRM} onConfirm={onConfirm} onClose={onClose}>
			<p>O link de “contrato.pdf” não vai mais abrir.</p>
		</ConfirmDialog>,
	);
}

describe('ConfirmDialog', () => {
	it('names what it is about and starts on Cancel, so a stray Enter does not go ahead', () => {
		renderConfirm(vi.fn());

		const dialog = screen.getByRole('dialog', { name: TITLE });

		const buttons = screen.getAllByRole('button').map((button) => button.textContent);

		expect(dialog.textContent).toContain('contrato.pdf');
		// The native dialog focuses its first control (the browser test checks the focus itself).
		expect(buttons).toEqual([i18n.t('confirm.cancel'), CONFIRM]);
	});

	it('closes without acting on Cancel', async () => {
		const onConfirm = vi.fn();
		const onClose = vi.fn();

		renderConfirm(onConfirm, onClose);
		await userEvent.setup().click(screen.getByRole('button', { name: i18n.t('confirm.cancel') }));

		expect(onClose).toHaveBeenCalled();
		expect(onConfirm).not.toHaveBeenCalled();
	});

	it('waits on the action, so a second click does not repeat it', async () => {
		let finish: () => void = () => undefined;
		const onConfirm = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				}),
		);
		const user = userEvent.setup();

		renderConfirm(onConfirm);

		const confirm = screen.getByRole('button', { name: CONFIRM });

		await user.click(confirm);
		await user.click(confirm);

		expect(onConfirm).toHaveBeenCalledTimes(1);
		expect((confirm as HTMLButtonElement).disabled).toBe(true);
		finish();
	});
});
