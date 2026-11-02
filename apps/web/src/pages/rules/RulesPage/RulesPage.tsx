import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Wand2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateRuleRequest, RuleDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { createRule, deleteRule, listRules, setRuleEnabled } from '@/api/rulesApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import LoadingRows from '@/components/ui/LoadingRows/LoadingRows';
import StateMessage from '@/components/ui/StateMessage/StateMessage';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import RuleForm from '../RuleForm/RuleForm';
import RuleRow from '../RuleRow/RuleRow';

/**
 * Rules that sort new files: made here or proposed by the assistant, applied as uploads to My files
 * complete. The first match wins; a rule can be turned off without losing it.
 */
export default function RulesPage(): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const listTitleId = useId();
	const [deleting, setDeleting] = useState<RuleDto | null>(null);
	const query = useQuery({ queryKey: QUERY_KEYS.rules, queryFn: listRules });
	const rules = queryStateOf(query);

	useDocumentTitle(t('rules.title'));

	async function refresh(): Promise<void> {
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.rules });
	}

	async function create(request: CreateRuleRequest): Promise<boolean> {
		const result = await createRule(request);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return false;
		}

		showToast({ tone: 'success', message: t('rules.created') });
		await refresh();

		return true;
	}

	async function toggle(rule: RuleDto): Promise<void> {
		const result = await setRuleEnabled(rule.id, !rule.isEnabled);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
		}

		await refresh();
	}

	async function remove(rule: RuleDto): Promise<void> {
		const result = await deleteRule(rule.id);

		setDeleting(null);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
		}

		await refresh();
	}

	return (
		<div className="page-narrow">
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.tools')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('rules.title')}
					</h1>
					<p className="page-desc">{t('rules.description')}</p>
				</div>
			</div>
			<div className="rules-page">
				<section className="rules-section" aria-label={t('rules.formTitle')}>
					<RuleForm onCreate={create} />
				</section>
				<section className="rules-section" aria-labelledby={listTitleId}>
					<h2 id={listTitleId} className="storage-section-title">
						{t('rules.listTitle')}
					</h2>
					<p className="storage-section-desc">{t('rules.listHint')}</p>
					{rules.status === 'loading' && <LoadingRows />}
					{rules.status === 'failed' && (
						<StateMessage
							tone="alert"
							title={t('states.loadFailed')}
							text={t('states.loadFailedHint')}
							action={{ label: t('session.retry'), onClick: rules.retry }}
						/>
					)}
					{rules.status === 'ready' && rules.data.items.length === 0 && (
						<StateMessage icon={Wand2} title={t('rules.none')} text={t('rules.noneHint')} />
					)}
					{rules.status === 'ready' && rules.data.items.length > 0 && (
						<ol className="card rule-list">
							{rules.data.items.map((rule) => (
								<RuleRow key={rule.id} rule={rule} onToggle={(target) => void toggle(target)} onDelete={setDeleting} />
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
