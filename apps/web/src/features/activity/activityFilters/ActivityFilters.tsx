import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import {
	ACTIVITY_KIND_EVENTS,
	activityKindSchema,
	groupOfEvent,
	nodeEventKindSchema,
	type ActivityFilter,
	type ActivityKind,
	type NodeEventKind,
} from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import EventIcon from '@/features/details/history/EventIcon';

import { eventToneOf } from '../eventTone';
import styles from './ActivityFilters.module.css';

type ActivityFiltersProps = {
	// A group of events, a single kind of event, or null for everything.
	readonly kind: ActivityFilter | null;
	readonly onChange: (kind: ActivityFilter | null) => void;
};

// Every kind of event, a group after the other, so the colors that go together sit together.
const EVENTS_BY_GROUP: ReadonlyArray<NodeEventKind> = activityKindSchema.options.flatMap((group) => ACTIVITY_KIND_EVENTS[group]);

/**
 * The activity's filter, all of it in sight: the groups on top, and below the kinds of event of the
 * group in view (all of them while nothing is picked), each in the color its lines wear. Picking a
 * kind picks its group too; picking it again goes back to the whole group.
 */
export default function ActivityFilters({ kind, onChange }: ActivityFiltersProps): ReactElement {
	const { t } = useTranslation();
	const event = eventOf(kind);
	const group = event === null ? groupOf(kind) : groupOfEvent(event);
	const events = group === null ? EVENTS_BY_GROUP : ACTIVITY_KIND_EVENTS[group];

	function handleGroup(picked: ActivityKind): void {
		const isTurningOff = picked === group && event === null;

		onChange(isTurningOff ? null : picked);
	}

	function handleEvent(picked: NodeEventKind): void {
		onChange(picked === event ? groupOfEvent(picked) : picked);
	}

	return (
		<div className={styles.activityFilters}>
			<div role="group" aria-label={t('activityPage.filters.groupsLabel')} className={styles.filterGroups}>
				<button type="button" className={styles.filterGroup} aria-pressed={group === null} onClick={() => onChange(null)}>
					{t('activityPage.filters.all')}
				</button>
				{activityKindSchema.options.map((option) => (
					<button key={option} type="button" className={styles.filterGroup} aria-pressed={group === option} onClick={() => handleGroup(option)}>
						{t(`activityPage.filters.${option}`)}
					</button>
				))}
			</div>
			<div role="group" aria-label={t('activityPage.filters.eventsLabel')} className={styles.filterEvents}>
				{events.map((option) => (
					<button
						key={option}
						type="button"
						className={styles.filterEvent}
						data-tone={eventToneOf(option)}
						aria-pressed={event === option}
						onClick={() => handleEvent(option)}
					>
						<EventIcon kind={option} size={ICON_SIZE.xs} />
						{t(`activityPage.filters.events.${option}`)}
					</button>
				))}
			</div>
		</div>
	);
}

function eventOf(kind: ActivityFilter | null): NodeEventKind | null {
	const parsed = nodeEventKindSchema.safeParse(kind);

	return parsed.success ? parsed.data : null;
}

function groupOf(kind: ActivityFilter | null): ActivityKind | null {
	const parsed = activityKindSchema.safeParse(kind);

	return parsed.success ? parsed.data : null;
}
