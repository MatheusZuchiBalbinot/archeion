import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { removeFromCollection } from '@/api/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';

type CollectionRef = {
	readonly id: string;
	readonly name: string;
};

/**
 * Takes an item out of the collection on screen right away: the item stays where it is, so there
 * is nothing to confirm. Null when no collection is on screen.
 */
export function useRemoveFromCollection(collection: CollectionRef | null): ((node: NodeDto) => void) | null {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	if (collection === null) {
		return null;
	}

	const { id, name } = collection;

	async function remove(node: NodeDto): Promise<void> {
		const result = await removeFromCollection(id, node.id);

		if (!result.ok) {
			showToast({ tone: 'error', message: t('folders.errors.generic') });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });
		showToast({ tone: 'success', message: t('collections.toasts.removed', { name: node.name, collection: name }) });
	}

	return (node) => void remove(node);
}
