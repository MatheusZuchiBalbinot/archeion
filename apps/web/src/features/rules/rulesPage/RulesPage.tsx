import { useQuery } from '@tanstack/react-query';
import { Wand2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { type CreateRuleRequest, type NodeDto, type RuleDto, type RuleMove } from '@archeion/shared';

import { applyRule, createRule, deleteRule, moveRule, rulesQuery, updateRule } from '@/api/account/rulesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import { useUndo } from '@/features/items/data/useUndo/useUndo';
import { useSignedInUser } from '@/features/session/signedInUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/lib/cx';
import storageSectionStyles from '@/styles/modules/storageSection.module.css';

import RuleForm from '../ruleForm/RuleForm';
import RuleRow from '../ruleRow/RuleRow';
import styles from './RulesPage.module.css';

/**
 * The first match wins; a rule can be turned off without losing it.
 */
export default function RulesPage(): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const listTitleId = useId();
	const [deleting, setDeleting] = useState<RuleDto | null>(null);
	const [editing, setEditing] = useState<RuleDto | null>(null);
	const { rootFolderId } = useSignedInUser();
	const undo = useUndo();
	const query = useQuery(rulesQuery);
	const rules = queryStateOf(query);
	// Turning a rule on or off and deleting it fetch the list again even when they fail: it may be stale.
	const refetched = [QUERY_KEYS.rules];
	const creating = useApiMutation({ call: createRule, invalidates: refetched, failureDisplay: 'toast' });
	const toggling = useApiMutation({
		call: toggledRule,
		invalidates: [],
		invalidatesEitherWay: refetched,
		failureDisplay: 'toast',
	});
	const saving = useApiMutation({ call: savedRule, invalidates: refetched, failureDisplay: 'toast' });
	const moving = useApiMutation({
		call: movedRule,
		invalidates: [],
		invalidatesEitherWay: refetched,
		failureDisplay: 'toast',
	});
	// Applying moves files: the drive under `folders` refreshes with the rules.
	const applying = useApiMutation({
		call: (rule: RuleDto) => applyRule(rule.id),
		invalidates: [QUERY_KEYS.folders],
		failureDisplay: 'toast',
	});
	const removing = useApiMutation({
		call: (rule: RuleDto) => deleteRule(rule.id),
		invalidates: [],
		invalidatesEitherWay: refetched,
		failureDisplay: 'toast',
	});

	useDocumentTitle(t('rules.title'));

	async function create(request: CreateRuleRequest): Promise<boolean> {
		const result = await creating.run(request);

		if (result.ok) {
			showToast({ tone: 'success', message: t('rules.created') });
		}

		return result.ok;
	}

	async function save(request: CreateRuleRequest): Promise<boolean> {
		if (editing === null) {
			return create(request);
		}

		const result = await saving.run({ rule: editing, request });

		if (result.ok) {
			setEditing(null);
			showToast({ tone: 'success', message: t('rules.saved') });
		}

		return result.ok;
	}

	async function apply(rule: RuleDto): Promise<void> {
		const result = await applying.run(rule);

		if (!result.ok) {
			return;
		}

		// They all came from My files: "Undo" sends them back there.
		const before = result.data.items.map((item): NodeDto => ({ ...item, parentId: rootFolderId }));
		const actions = before.length > 0 ? [undo.undoMove(before)] : [];

		showToast({
			tone: 'success',
			message: t('rules.appliedNow', { count: before.length, skipped: result.data.skipped }),
			actions,
		});
	}

	async function toggle(rule: RuleDto): Promise<void> {
		await toggling.run(rule);
	}

	async function remove(rule: RuleDto): Promise<void> {
		await removing.run(rule);
		setDeleting(null);
	}

	return (
		<div className="page-narrow">
			<PageHeader eyebrow={t('nav.sections.tools')} title={t('rules.title')} description={t('rules.description')} />
			<div className={styles.rulesPage}>
				<section className={styles.rulesSection} aria-label={t('rules.formTitle')}>
					{/* Keyed by the rule edited: picking another starts the form over with its fields. */}
					<RuleForm key={editing?.id ?? 'new'} editing={editing} onSubmit={save} onCancel={() => setEditing(null)} />
				</section>
				<section className={styles.rulesSection} aria-labelledby={listTitleId}>
					<h2 id={listTitleId} className={storageSectionStyles.storageSectionTitle}>
						{t('rules.listTitle')}
					</h2>
					<p className={storageSectionStyles.storageSectionDesc}>{t('rules.listHint')}</p>
					{rules.status === STATUS.loading && <LoadingRows />}
					{rules.status === STATUS.failed && (
						<StateMessage
							tone="alert"
							title={t('states.loadFailed')}
							text={t('states.loadFailedHint')}
							action={{ label: t('session.retry'), onClick: rules.retry }}
						/>
					)}
					{rules.status === STATUS.ready && rules.data.items.length === 0 && (
						<StateMessage icon={Wand2} title={t('rules.none')} text={t('rules.noneHint')} />
					)}
					{rules.status === STATUS.ready && rules.data.items.length > 0 && (
						<ol className={cx('card', styles.ruleList)}>
							{rules.data.items.map((rule, index) => (
								<RuleRow
									key={rule.id}
									rule={rule}
									isFirst={index === 0}
									isLast={index === rules.data.items.length - 1}
									onToggle={(target) => void toggle(target)}
									onMove={(target, direction) => void moving.run({ rule: target, direction })}
									onEdit={setEditing}
									onApply={(target) => void apply(target)}
									onDelete={setDeleting}
								/>
							))}
						</ol>
					)}
				</section>
			</div>
			{deleting !== null && (
				<ConfirmDialog
					title={t('rules.deleteTitle')}
					confirmLabel={t('rules.deleteConfirm')}
					onConfirm={() => remove(deleting)}
					onClose={() => setDeleting(null)}
				>
					<p>{t('rules.deleteText', { words: deleting.nameContains })}</p>
				</ConfirmDialog>
			)}
		</div>
	);
}

function toggledRule(rule: RuleDto): ReturnType<typeof updateRule> {
	return updateRule(rule.id, { isEnabled: !rule.isEnabled });
}

function savedRule({
	rule,
	request,
}: {
	readonly rule: RuleDto;
	readonly request: CreateRuleRequest;
}): ReturnType<typeof updateRule> {
	return updateRule(rule.id, {
		nameContains: request.nameContains,
		fileType: request.fileType ?? null,
		destinationId: request.destinationId,
	});
}

function movedRule({
	rule,
	direction,
}: {
	readonly rule: RuleDto;
	readonly direction: RuleMove;
}): ReturnType<typeof moveRule> {
	return moveRule(rule.id, direction);
}
