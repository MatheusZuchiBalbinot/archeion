import type { NodeEventKind } from '@archeion/shared';

// What an event did to an item, by color: gone, made or back, changed, shared, or only opened.
export const EVENT_TONE = { danger: 'danger', success: 'success', info: 'info', shared: 'shared', neutral: 'neutral' } as const;

export type EventTone = (typeof EVENT_TONE)[keyof typeof EVENT_TONE];

const TONES: Readonly<Record<NodeEventKind, EventTone>> = {
	trashed: EVENT_TONE.danger,
	unshared: EVENT_TONE.danger,
	created: EVENT_TONE.success,
	received: EVENT_TONE.success,
	restored: EVENT_TONE.success,
	moved: EVENT_TONE.info,
	renamed: EVENT_TONE.info,
	updated: EVENT_TONE.info,
	rewound: EVENT_TONE.info,
	shared: EVENT_TONE.shared,
	link_opened: EVENT_TONE.shared,
	viewed: EVENT_TONE.neutral,
	downloaded: EVENT_TONE.neutral,
};

export function eventToneOf(kind: NodeEventKind): EventTone {
	return TONES[kind];
}
