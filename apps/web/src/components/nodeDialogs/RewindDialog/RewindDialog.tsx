import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_REWIND_DAYS, type RewindPlan } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { applyRewind, getRewindPlan } from '@/api/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useToast } from '@/components/toast/toastContext/toastContext';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import Dialog from '@/components/ui/Dialog/Dialog';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';
import { fromLocalMinute, toLocalMinute } from '@/domain/items/rewindMoment';
import { useNow } from '@/hooks/useNow';

type RewindDialogProps = {
	readonly folder: { readonly id: string; readonly name: string };
	readonly onClose: () => void;
};

type PlanSummaryProps = {
	readonly plan: RewindPlan;
};

type PlanListProps = {
	readonly title: string;
	readonly names: ReadonlyArray<string>;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const ICON_SIZE = 16;
// The names shown under each kind of change; the count says the rest.
const NAMES_SHOWN = 5;

/**
 * Puts a folder and everything below it back to a moment: first what would change (the content of
 * files, what was deleted since, what was made since), then, on confirming, the change itself.
 * Renames and moves are not undone, and everything it does can be undone.
 */
export default function RewindDialog({ folder, onClose }: RewindDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const momentId = useId();
	const [moment, setMoment] = useState(() => toLocalMinute(new Date(Date.now() - DAY_MS)));
	const [plannedAt, setPlannedAt] = useState<string | null>(null);
	const [isApplying, setIsApplying] = useState(false);
	const planQuery = useQuery({
		queryKey: QUERY_KEYS.rewindPlan(folder.id, plannedAt),
		queryFn: () => getRewindPlan(folder.id, plannedAt ?? ''),
		enabled: plannedAt !== null,
	});
	const plan = queryStateOf(planQuery);
	const now = useNow();
	const earliest = toLocalMinute(new Date(now.getTime() - MAX_REWIND_DAYS * DAY_MS));

	function handleMomentChange(event: ChangeEvent<HTMLInputElement>): void {
		setMoment(event.target.value);
		setPlannedAt(null);
	}

	function handlePlan(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		setPlannedAt(fromLocalMinute(moment));
	}

	async function apply(at: string): Promise<void> {
		setIsApplying(true);

		const result = await applyRewind(folder.id, at);

		setIsApplying(false);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash });
		showToast({ tone: 'success', message: t('rewind.done', { count: result.data.versions + result.data.restores + result.data.removals }) });
		onClose();
	}

	return (
		<Dialog title={t('rewind.title', { name: folder.name })} onClose={onClose}>
			<p className="dialog-lead">{t('rewind.lead')}</p>
			<form className="rewind-moment" onSubmit={handlePlan}>
				<div className="field">
					<label htmlFor={momentId}>{t('rewind.momentLabel')}</label>
					<input id={momentId} type="datetime-local" value={moment} min={earliest} max={toLocalMinute(now)} onChange={handleMomentChange} required />
				</div>
				<button type="submit" className="button button-secondary">
					{t('rewind.preview')}
				</button>
			</form>
			{plannedAt !== null && plan.status !== 'ready' && <InlineStatus state={plan} />}
			{plannedAt !== null && plan.status === 'ready' && <PlanSummary plan={plan.data} />}
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.moveDialog.cancel')}
				</button>
				{plannedAt !== null && plan.status === 'ready' && hasChanges(plan.data) && (
					<BusyButton className="button" isBusy={isApplying} onClick={() => void apply(plannedAt)}>
						<History size={ICON_SIZE} aria-hidden="true" />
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
		<div role="status" className="rewind-plan">
			{plan.versions.length > 0 && (
				<PlanList title={t('rewind.versions', { count: plan.versions.length })} names={plan.versions.map((item) => item.name)} />
			)}
			{plan.restores.length > 0 && (
				<PlanList title={t('rewind.restores', { count: plan.restores.length })} names={plan.restores.map((item) => item.name)} />
			)}
			{plan.removals.length > 0 && (
				<PlanList title={t('rewind.removals', { count: plan.removals.length })} names={plan.removals.map((item) => item.name)} />
			)}
			<p className="field-hint">{t('rewind.notUndone')}</p>
		</div>
	);
}

function PlanList({ title, names }: PlanListProps): ReactElement {
	const { t } = useTranslation();
	const hidden = names.length - NAMES_SHOWN;

	return (
		<div className="rewind-plan-group">
			<p className="rewind-plan-title">{title}</p>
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
