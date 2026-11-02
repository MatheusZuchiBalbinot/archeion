import {
	ArrowRightLeft,
	Download,
	Eye,
	FilePlus2,
	History,
	Inbox,
	Link2,
	Link2Off,
	PencilLine,
	RefreshCw,
	Rewind,
	SquareArrowOutUpRight,
	Trash2,
	type LucideIcon,
} from 'lucide-react';
import { createElement, type ReactElement } from 'react';

import type { NodeEventKind } from '@archeion/shared';

type EventIconProps = {
	readonly kind: NodeEventKind;
	readonly size: number;
};

const EVENT_ICONS: Readonly<Record<NodeEventKind, LucideIcon>> = {
	created: FilePlus2,
	renamed: PencilLine,
	moved: ArrowRightLeft,
	restored: History,
	shared: Link2,
	updated: RefreshCw,
	viewed: Eye,
	downloaded: Download,
	link_opened: SquareArrowOutUpRight,
	unshared: Link2Off,
	received: Inbox,
	trashed: Trash2,
	rewound: Rewind,
};

// The picture beside a line of history; the line's words say the same, so screen readers skip it.
export default function EventIcon({ kind, size }: EventIconProps): ReactElement {
	return createElement(EVENT_ICONS[kind], { size, 'aria-hidden': true });
}
