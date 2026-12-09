import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useWarnBeforeUnload } from '@/hooks/useWarnBeforeUnload';
import { localeOf } from '@/lib/format/locale';

import UploadDock from '../uploadDock/UploadDock';
import { isFinished, UploadsContext } from '../uploadsContext';
import { announceFinished } from '../uploadTexts';
import { useUploadQueue } from './useUploadQueue';

type UploadsProviderProps = {
	// The signed-in person, or null: a change cancels and clears the uploads.
	readonly sessionKey: string | null;
	readonly children: ReactNode;
};

/**
 * The live region is rendered even when empty: screen readers only announce changes.
 */
export default function UploadsProvider({ sessionKey, children }: UploadsProviderProps): ReactElement {
	const { t, i18n } = useTranslation();
	const uploads = useUploadQueue(sessionKey);
	const locale = localeOf(i18n);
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
