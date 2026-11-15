import { literalsOf } from './literals';

// What the drive has to tell its owner, as the assistant reads it: a file opened through its link,
// files sent into a folder through an upload link, a collection opened as an album, an upload link
// about to end, a link about to stop working, a document about to fall due.
export const NOTIFICATION_KINDS = ['linkOpened', 'filesReceived', 'albumOpened', 'uploadLinkEnding', 'linkExpiring', 'documentDue'] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_KIND = literalsOf(NOTIFICATION_KINDS);
