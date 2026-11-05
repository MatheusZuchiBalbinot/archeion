import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { nodeNameSchema } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { startWithSamples } from '@/api/sessionApi';
import { useToast } from '@/components/toast/toastContext';

export type SampleStart = {
	readonly isBusy: boolean;
	readonly start: () => void;
};

/**
 * Fills an empty drive with the sample files, in a folder named in the person's language. It takes
 * a few seconds: every file goes through the usual upload.
 */
export function useStartWithSamples(): SampleStart {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const [isBusy, setIsBusy] = useState(false);

	async function start(): Promise<void> {
		setIsBusy(true);

		const folderName = nodeNameSchema.parse(t('samples.folderName'));
		const result = await startWithSamples({ folderName });

		setIsBusy(false);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		showToast({ tone: 'success', message: t('samples.created', { name: result.data.name }) });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
	}

	return { isBusy, start: () => void start() };
}
