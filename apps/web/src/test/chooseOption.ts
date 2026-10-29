import { within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/**
 * Opens a `Select` (its combobox) and clicks the option labelled `optionLabel`, as a person would.
 */
export async function chooseOption(user: UserEvent, combobox: HTMLElement, optionLabel: string): Promise<void> {
	await user.click(combobox);

	const listbox = document.getElementById(combobox.getAttribute('aria-controls') ?? '');

	if (listbox === null) {
		throw new Error('The select did not open');
	}

	await user.click(within(listbox).getByRole('option', { name: optionLabel }));
}
