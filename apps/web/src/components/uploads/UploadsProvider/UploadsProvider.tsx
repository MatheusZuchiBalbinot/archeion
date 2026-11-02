import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import UploadDock from '../UploadDock/UploadDock';
import { isFinished, UploadsContext } from '../uploadsContext/uploadsContext';
import { announceFinished } from '../uploadTexts/uploadTexts';
import { useUploadQueue } from './useUploadQueue';
import { useWarnBeforeUnload } from './useWarnBeforeUnload';

type UploadsProviderProps = {
	// The signed-in person, or null: a change cancels and clears the uploads.
	readonly sessionKey: string | null;
	readonly children: ReactNode;
};

/**
 * Keeps the uploads going while the person moves between pages of the session; signing out ends
 * them. The live region announces each file as it finishes, on whatever page is open, and is
 * rendered even when empty, because screen readers only announce changes.
 */
export default function UploadsProvider({ sessionKey, children }: UploadsProviderProps): ReactElement {
	const { t, i18n } = useTranslation();
	const uploads = useUploadQueue(sessionKey);
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const lastFinished = uploads.uploads.findLast(isFinished);
	const announcement = lastFinished === undefined ? '' : announceFinished(lastFinished, t, locale);
	const hasUnfinished = uploads.uploads.some((upload) => !isFinished(upload));

	useWarnBeforeUnload(hasUnfinished);

	return (
		<UploadsContext value={uploads}>
			{children}
			<UploadDock />
			<div role="status" className="visually-hidden">
				{announcement}
			</div>
		</UploadsContext>
	);
}
