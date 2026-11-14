import type { TFunction } from 'i18next';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type DriveEvent } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import { describeEvent } from '@/features/details/history/describeEvent/describeEvent';
import EventIcon from '@/features/details/history/EventIcon';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import NodeIcon from '@/features/items/NodeIcon';
import type { DayGroup } from '@/features/photos/dayGroups/dayGroups';
import { cx } from '@/lib/cx';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import { eventToneOf } from '../eventTone';
import styles from './ActivityDay.module.css';

type ActivityDayProps = {
	readonly day: DayGroup<DriveEvent>;
	readonly title: string;
};

type ActivityLineProps = {
	readonly entry: DriveEvent;
	// From the day: one subscription to the language per list, not one per line.
	readonly t: TFunction;
	readonly timeFormat: Intl.DateTimeFormat;
};

const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

// One day of the drive's activity: the day as a heading, then what happened, newest first.
export default function ActivityDay({ day, title }: ActivityDayProps): ReactElement {
	const headingId = useId();
	const { t, i18n } = useTranslation();
	const timeFormat = dateTimeFormat(localeOf(i18n), TIME_FORMAT);

	return (
		<section className={styles.activityDay} aria-labelledby={headingId}>
			<h2 id={headingId} className={styles.activityDayTitle}>
				{title}
			</h2>
			<ol className={cx('card', styles.activityLines)}>
				{day.items.map((entry) => (
					<ActivityLine key={entry.id} entry={entry} t={t} timeFormat={timeFormat} />
				))}
			</ol>
		</section>
	);
}

// The item as it is now (its name opens it, as anywhere in the drive), what happened, where it is, and when.
function ActivityLine({ entry, t, timeFormat }: ActivityLineProps): ReactElement {
	const { node, location } = entry.item;
	const time = timeFormat.format(new Date(entry.event.at));

	return (
		<li className={styles.activityLine}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE.lg} color={node.kind === NODE_KIND.folder ? node.color : null} />
			<div className={styles.activityLineText}>
				<ItemName item={fromLocatedNode(entry.item)} t={t} />
				<span className={styles.activityLineWhat} data-tone={eventToneOf(entry.event.kind)}>
					<EventIcon kind={entry.event.kind} size={ICON_SIZE.xs} />
					<span className={styles.activityLineWords}>
						{describeEvent(entry.event, t)} · <LocationLink location={location} t={t} />
					</span>
				</span>
			</div>
			<time dateTime={entry.event.at}>{time}</time>
		</li>
	);
}
