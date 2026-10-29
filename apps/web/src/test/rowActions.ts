import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import i18n from 'i18next';

/**
 * Opens the actions menu of the item called `itemName` and picks the action labelled `actionLabel`.
 */
export async function pickRowAction(user: UserEvent, itemName: string, actionLabel: string): Promise<void> {
	await user.click(await screen.findByRole('button', { name: i18n.t('folders.actionsLabel', { name: itemName }) }));
	await user.click(screen.getByRole('button', { name: actionLabel }));
}

/**
 * Opens "New" in the sidebar and picks "New folder", which opens the name dialog.
 */
export async function openNewFolderDialog(user: UserEvent): Promise<void> {
	await user.click(await screen.findByRole('button', { name: i18n.t('newMenu.label') }));
	await user.click(screen.getByRole('button', { name: i18n.t('folders.newFolder') }));
}
