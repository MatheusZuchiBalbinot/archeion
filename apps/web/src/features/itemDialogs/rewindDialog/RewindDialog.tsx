import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_REWIND_DAYS, MS_PER_DAY, type NodeId, type RewindPlan } from '@archeion/shared';

import { applyRewind, rewindPlanQuery } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import { useNow } from '@/hooks/useNow';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import { fromLocalMinute, toLocalMinute } from '../rewindMoment/rewindMoment';
import styles from './RewindDialog.module.css';

type RewindDialogProps = {
	readonly folder: { readonly id: NodeId; readonly name: string };
	readonly onClose: () => void;
};

type PlanSummaryProps = {
	readonly plan: RewindPlan;
};

type PlanListProps = {
	readonly title: string;
	readonly names: ReadonlyArray<string>;
};

// The names shown under each kind of change; the count says the rest.
const NAMES_SHOWN = 5;

/** Renames and moves are not undone, and everything it does can be undone. */
export default function RewindDialog({ folder, onClose }: RewindDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const momentId = useId();
	const [moment, setMoment] = useState(() => toLocalMinute(new Date(Date.now() - MS_PER_DAY)));
	const [plannedAt, setPlannedAt] = useState<string | null>(null);
	const applying = useApiMutation({
		call: applyRewind,
		invalidates: [QUERY_KEYS.folders, QUERY_KEYS.driveWide, QUERY_KEYS.trash],
		failureDisplay: 'toast',
	});
	const planQuery = useQuery(rewindPlanQuery(folder.id, plannedAt));
	const plan = queryStateOf(planQuery);
	const now = useNow();
	const earliest = toLocalMinute(new Date(now.getTime() - MAX_REWIND_DAYS * MS_PER_DAY));

	function handleMomentChange(event: ChangeEvent<HTMLInputElement>): void {
		setMoment(event.target.value);
		setPlannedAt(null);
	}

	function handlePlan(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		setPlannedAt(fromLocalMinute(moment));
	}

	async function apply(at: string, confirmed: RewindPlan): Promise<void> {
		const itemIds = [...confirmed.versions, ...confirmed.restores, ...confirmed.removals].map((item) => item.id);
		const result = await applying.run({ folderId: folder.id, at, itemIds });

		if (!result.ok) {
			return;
		}

		showToast({
			tone: 'success',
			message: t('rewind.done', { count: result.data.versions + result.data.restores + result.data.removals }),
		});
		onClose();
	}

	return (
		<Dialog title={t('rewind.title', { name: folder.name })} onClose={onClose}>
			<p className={dialogsStyles.dialogLead}>{t('rewind.lead')}</p>
			<form className={styles.rewindMoment} onSubmit={handlePlan}>
				<div className="field">
					<label htmlFor={momentId}>{t('rewind.momentLabel')}</label>
					<input
						id={momentId}
						type="datetime-local"
						value={moment}
						min={earliest}
						max={toLocalMinute(now)}
						onChange={handleMomentChange}
						required
					/>
				</div>
				<button type="submit" className="button button-secondary">
					{t('rewind.preview')}
				</button>
			</form>
			{plannedAt !== null && plan.status !== STATUS.ready && <InlineStatus state={plan} />}
			{plannedAt !== null && plan.status === STATUS.ready && <PlanSummary plan={plan.data} />}
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.moveDialog.cancel')}
				</button>
				{plannedAt !== null && plan.status === STATUS.ready && hasChanges(plan.data) && (
					<BusyButton className="button" isBusy={applying.isRunning} onClick={() => void apply(plannedAt, plan.data)}>
						<History size={ICON_SIZE.md} aria-hidden="true" />
						{t('rewind.apply')}
					</BusyButton>
				)}
			</div>
		</Dialog>
	);
}

function PlanSummary({ plan }: PlanSummaryProps): ReactElement {
	const { t } = useTranslation();

	if (!hasChanges(plan)) {
		return (
			<p role="status" className="muted">
				{t('rewind.nothing')}
			</p>
		);
	}

	return (
		<div role="status" className={styles.rewindPlan}>
			{plan.versions.length > 0 && (
				<PlanList
					title={t('rewind.versions', { count: plan.versions.length })}
					names={plan.versions.map((item) => item.name)}
				/>
			)}
			{plan.restores.length > 0 && (
				<PlanList
					title={t('rewind.restores', { count: plan.restores.length })}
					names={plan.restores.map((item) => item.name)}
				/>
			)}
			{plan.removals.length > 0 && (
				<PlanList
					title={t('rewind.removals', { count: plan.removals.length })}
					names={plan.removals.map((item) => item.name)}
				/>
			)}
			<p className="field-hint">{t('rewind.notUndone')}</p>
		</div>
	);
}

function PlanList({ title, names }: PlanListProps): ReactElement {
	const { t } = useTranslation();
	const hidden = names.length - NAMES_SHOWN;

	return (
		<div className={styles.rewindPlanGroup}>
			<p className={styles.rewindPlanTitle}>{title}</p>
			<ul>
				{names.slice(0, NAMES_SHOWN).map((name, index) => (
					<li key={`${name}-${String(index)}`}>{name}</li>
				))}
			</ul>
			{hidden > 0 && <p className="field-hint">{t('rewind.more', { count: hidden })}</p>}
		</div>
	);
}

function hasChanges(plan: RewindPlan): boolean {
	return plan.versions.length + plan.restores.length + plan.removals.length > 0;
}
