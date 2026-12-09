import { literalsOf } from './literals';

const NOTIFICATION_KINDS = [
	'linkOpened',
	'filesReceived',
	'albumOpened',
	'uploadLinkEnding',
	'linkExpiring',
	'documentDue',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_KIND = literalsOf(NOTIFICATION_KINDS);
