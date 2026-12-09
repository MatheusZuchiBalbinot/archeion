import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';

/**
 * Opens the actions menu of the item called `itemName` and picks the action labelled `actionLabel`.
 * `scope` narrows the search to one part of a page that lists the same item twice.
 */
export async function pickRowAction(
	user: UserEvent,
	itemName: string,
	actionLabel: string,
	scope: HTMLElement = document.body,
): Promise<void> {
	const trigger = await within(scope).findByRole('button', {
		name: i18n.t('folders.actionsLabel', { name: itemName }),
	});

	await user.click(trigger);

	// Inside the menu that opened: a page can have a button with the same label elsewhere.
	const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '');

	if (menu === null) {
		throw new Error(`The actions menu of ${itemName} did not open`);
	}

	await user.click(within(menu).getByRole('button', { name: actionLabel }));
}

/**
 * Opens "New" in the sidebar and picks "New folder", which opens the name dialog.
 */
export async function openNewFolderDialog(user: UserEvent): Promise<void> {
	await user.click(await screen.findByRole('button', { name: i18n.t('newMenu.label') }));
	await user.click(screen.getByRole('button', { name: i18n.t('folders.newFolder') }));
}
