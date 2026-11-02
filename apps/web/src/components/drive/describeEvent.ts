import type { TFunction } from 'i18next';

import type { NodeEventDto } from '@archeion/shared';

import { assertUnreachable } from '@/lib/assertUnreachable';

// The moment a folder went back to, as a person would say it.
const REWOUND_FORMAT = { when: { dateStyle: 'medium', timeStyle: 'short' } } as const;

// One line of an item's history, as the details panel and the activity page tell it.
// oxlint-disable-next-line complexity -- One case per kind of event, exhaustive: a new kind is a compile error here, not a split.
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
		case 'viewed':
			return t('details.events.viewed');
		case 'downloaded':
			return t('details.events.downloaded');
		case 'link_opened':
			return t('details.events.link_opened');
		case 'unshared':
			return t('details.events.unshared');
		case 'received':
			return t('details.events.received', { name: event.name ?? '' });
		case 'trashed':
			return t('details.events.trashed');
		case 'rewound':
			return event.rewoundTo === null
				? t('details.events.rewoundSomewhen')
				: t('details.events.rewound', { when: new Date(event.rewoundTo), formatParams: REWOUND_FORMAT });
		default:
			return assertUnreachable(event.kind);
	}
}
