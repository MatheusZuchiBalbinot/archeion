import type { TFunction } from 'i18next';

import type { NodeEventDto } from '@archeion/shared';

import { assertUnreachable } from '@/lib/assertUnreachable';

// One line of an item's history, as the details panel and the activity page tell it.
export function describeEvent(event: NodeEventDto, t: TFunction): string {
	switch (event.kind) {
		case 'created':
			return t('details.events.created', { name: event.name ?? '' });
		case 'renamed':
			return t('details.events.renamed', { name: event.name ?? '' });
		case 'moved':
			return event.folder === null
				? t('details.events.movedGone')
				: t('details.events.moved', { folder: event.folder.isRoot ? t('folders.rootName') : event.folder.name });
		case 'restored':
			return t('details.events.restored');
		case 'shared':
			return t('details.events.shared');
		case 'updated':
			return t('details.events.updated');
		default:
			return assertUnreachable(event.kind);
	}
}
