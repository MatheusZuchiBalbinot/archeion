import { useTranslation } from 'react-i18next';

import { nodeNameSchema } from '@archeion/shared';

import { startWithSamples } from '@/api/account/sessionApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import { useGoTo } from '@/features/items/data/useGoTo';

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
	const goTo = useGoTo();
	const starting = useApiMutation({ call: startWithSamples, invalidates: [QUERY_KEYS.folders], failureDisplay: 'toast' });

	async function start(): Promise<void> {
		const folderName = nodeNameSchema.parse(t('samples.folderName'));
		const result = await starting.run({ folderName });

		if (result.ok) {
			showToast({ tone: 'success', message: t('samples.created', { name: result.data.name }), actions: [goTo.intoFolder(result.data.id)] });
		}
	}

	return { isBusy: starting.isRunning, start: () => void start() };
}
