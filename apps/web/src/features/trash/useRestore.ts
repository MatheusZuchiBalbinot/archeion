import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { RestoreConflict, RestoreResolution } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { restoreFromTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import { STATUS } from '@/constants/archeion';

export type Resolutions = ReadonlyMap<string, RestoreResolution>;

export type RestoreControls = {
	readonly restore: (batchIds: ReadonlyArray<string>) => void;
	// What the conflict dialog shows; null when there is nothing to settle.
	readonly conflicts: ReadonlyArray<RestoreConflict> | null;
	readonly resolve: (resolutions: Resolutions) => void;
	readonly cancel: () => void;
};

// A restore waiting for the person to settle its conflicts; the choices made so far are kept.
type PendingRestore = {
	readonly batchIds: ReadonlyArray<string>;
	readonly resolutions: Resolutions;
	readonly conflicts: ReadonlyArray<RestoreConflict>;
};

/**
 * Restores trashed items. The API restores all of them or none, so on a conflict nothing changed
 * yet: the dialog asks what to do, and the same request goes again with the answers.
 */
export function useRestore(): RestoreControls {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const [pending, setPending] = useState<PendingRestore | null>(null);

	async function send(batchIds: ReadonlyArray<string>, resolutions: Resolutions): Promise<void> {
		const items = batchIds.map((batchId) => ({ batchId, resolution: resolutions.get(batchId) }));
		const result = await restoreFromTrash({ items });

		if (!result.ok) {
			setPending(null);
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		if (result.data.status === STATUS.conflicts) {
			setPending({ batchIds, resolutions, conflicts: result.data.conflicts });

			return;
		}

		setPending(null);
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
		]);
		showToast({ tone: 'success', message: t('trash.toasts.restored', { count: result.data.count }) });
	}

	function resolve(resolutions: Resolutions): void {
		if (pending === null) {
			return;
		}

		const merged = new Map([...pending.resolutions, ...resolutions]);

		void send(pending.batchIds, merged);
	}

	return { restore: (batchIds) => void send(batchIds, new Map()), conflicts: pending?.conflicts ?? null, resolve, cancel: () => setPending(null) };
}
