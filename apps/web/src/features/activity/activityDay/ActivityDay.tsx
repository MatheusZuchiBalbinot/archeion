import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DriveEvent } from '@archeion/shared';

import { describeEvent } from '@/features/details/history/describeEvent/describeEvent';
import EventIcon from '@/features/details/history/EventIcon';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/locationLink/LocationLink';
import type { NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import type { DayGroup } from '@/features/photos/domain/dayGroups/dayGroups';
import { cx } from '@/lib/cx';

import styles from './ActivityDay.module.css';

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
		<section className={styles.activityDay} aria-labelledby={headingId}>
			<h2 id={headingId} className={styles.activityDayTitle}>
				{title}
			</h2>
			<ol className={cx('card', styles.activityLines)}>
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
		<li className={styles.activityLine}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} color={node.kind === 'folder' ? node.color : null} />
			<div className={styles.activityLineText}>
				<ItemName item={fromLocatedNode(entry.item)} actions={actions} />
				<span className="activity-line-what" data-kind={entry.event.kind}>
					<EventIcon kind={entry.event.kind} size={EVENT_ICON_SIZE} />
					<span className={styles.activityLineWords}>
						{describeEvent(entry.event, t)} · <LocationLink location={location} />
					</span>
				</span>
			</div>
			<time dateTime={entry.event.at}>{time}</time>
		</li>
	);
}
