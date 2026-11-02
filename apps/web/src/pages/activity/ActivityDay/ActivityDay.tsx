import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DriveEvent } from '@archeion/shared';

import { describeEvent } from '@/components/details/describeEvent/describeEvent';
import EventIcon from '@/components/details/EventIcon/EventIcon';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import ItemName from '@/components/nodes/ItemName/ItemName';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import type { DayGroup } from '@/domain/items/dayGroups';

type ActivityDayProps = {
	readonly day: DayGroup<DriveEvent>;
	readonly title: string;
	readonly actions: NodeActions;
};

type ActivityLineProps = {
	readonly entry: DriveEvent;
	readonly actions: NodeActions;
};

const ICON_SIZE = 18;
const EVENT_ICON_SIZE = 13;
const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

// One day of the drive's activity: the day as a heading, then what happened, newest first.
export default function ActivityDay({ day, title, actions }: ActivityDayProps): ReactElement {
	const headingId = useId();

	return (
		<section className="activity-day" aria-labelledby={headingId}>
			<h2 id={headingId} className="activity-day-title">
				{title}
			</h2>
			<ol className="card activity-lines">
				{day.items.map((entry) => (
					<ActivityLine key={entry.id} entry={entry} actions={actions} />
				))}
			</ol>
		</section>
	);
}

// The item as it is now (its name opens it, as anywhere in the drive), what happened, where it is, and when.
function ActivityLine({ entry, actions }: ActivityLineProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { node, location } = entry.item;
	const time = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, TIME_FORMAT).format(new Date(entry.event.at));

	return (
		<li className="activity-line">
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} color={node.kind === 'folder' ? node.color : null} />
			<div className="activity-line-text">
				<ItemName item={fromLocatedNode(entry.item)} actions={actions} />
				<span className="activity-line-what" data-kind={entry.event.kind}>
					<EventIcon kind={entry.event.kind} size={EVENT_ICON_SIZE} />
					<span className="activity-line-words">
						{describeEvent(entry.event, t)} · <LocationLink location={location} />
					</span>
				</span>
			</div>
			<time dateTime={entry.event.at}>{time}</time>
		</li>
	);
}
