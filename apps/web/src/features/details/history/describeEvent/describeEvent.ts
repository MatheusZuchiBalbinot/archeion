import type { TFunction } from 'i18next';

import type { NodeEventDto, NodeEventKind } from '@archeion/shared';

import { displayNameOf } from '@/features/items/folders';

type Describe = (event: NodeEventDto, t: TFunction) => string;

// The moment a folder went back to, as a person would say it.
const REWOUND_FORMAT = { when: { dateStyle: 'medium', timeStyle: 'short' } } as const;

// One describer per kind of event: a Record, so a new kind without a line here does not compile.
const DESCRIBERS: Readonly<Record<NodeEventKind, Describe>> = {
	created: (event, t) => t('details.events.created', { name: event.name ?? '' }),
	renamed: (event, t) => t('details.events.renamed', { name: event.name ?? '' }),
	moved: describeMove,
	restored: (_event, t) => t('details.events.restored'),
	shared: (_event, t) => t('details.events.shared'),
	updated: (_event, t) => t('details.events.updated'),
	viewed: (_event, t) => t('details.events.viewed'),
	downloaded: (_event, t) => t('details.events.downloaded'),
	link_opened: (_event, t) => t('details.events.link_opened'),
	unshared: (_event, t) => t('details.events.unshared'),
	received: (event, t) => t('details.events.received', { name: event.name ?? '' }),
	trashed: (_event, t) => t('details.events.trashed'),
	rewound: describeRewind,
};

// One line of an item's history, as the details panel and the activity page tell it.
export function describeEvent(event: NodeEventDto, t: TFunction): string {
	return DESCRIBERS[event.kind](event, t);
}

function describeMove(event: NodeEventDto, t: TFunction): string {
	if (event.folder === null) {
		return t('details.events.movedGone');
	}

	return t('details.events.moved', { folder: displayNameOf(event.folder, t) });
}

function describeRewind(event: NodeEventDto, t: TFunction): string {
	if (event.rewoundTo === null) {
		return t('details.events.rewoundSomewhen');
	}

	return t('details.events.rewound', { when: new Date(event.rewoundTo), formatParams: REWOUND_FORMAT });
}
