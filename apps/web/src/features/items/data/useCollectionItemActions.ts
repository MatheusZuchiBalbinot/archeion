import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { CollectionId, CollectionMoveRequest, NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { moveInCollection, removeFromCollection, setCollectionCover } from '@/api/drive/collectionsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';

export type CollectionRef = {
	readonly id: CollectionId;
	readonly name: string;
	readonly coverId: string | null;
};

// What an item's menu can do on its collection's page.
export type CollectionItemActions = {
	readonly coverId: string | null;
	// Out of the collection, the item staying where it is: nothing to confirm.
	readonly remove: (node: NodeDto) => void;
	readonly move: (node: NodeDto, direction: CollectionMoveRequest['direction']) => void;
	// The image as the album's cover, or none.
	readonly setCover: (node: NodeDto | null) => void;
};

/**
 * The actions on an item of the collection on screen, each right away and refreshing the
 * collection after. Null when no collection is on screen.
 */
export function useCollectionItemActions(collection: CollectionRef | null): CollectionItemActions | null {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	if (collection === null) {
		return null;
	}

	const { id, name, coverId } = collection;

	// The collection's list sits under the folders' key, and so does each one's items.
	async function settle(result: ApiResult<unknown>, success: string | null): Promise<void> {
		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.collections });

		if (success !== null) {
			showToast({ tone: 'success', message: success });
		}
	}

	async function remove(node: NodeDto): Promise<void> {
		await settle(await removeFromCollection(id, node.id), t('collections.toasts.removed', { name: node.name, collection: name }));
	}

	async function move(node: NodeDto, direction: CollectionMoveRequest['direction']): Promise<void> {
		await settle(await moveInCollection(id, node.id, direction), null);
	}

	async function setCover(node: NodeDto | null): Promise<void> {
		const message = node === null ? t('collections.toasts.coverCleared') : t('collections.toasts.coverSet', { name: node.name });

		await settle(await setCollectionCover(id, node?.id ?? null), message);
	}

	return {
		coverId,
		remove: (node) => void remove(node),
		move: (node, direction) => void move(node, direction),
		setCover: (node) => void setCover(node),
	};
}
