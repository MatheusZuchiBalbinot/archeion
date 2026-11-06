import { useQuery } from '@tanstack/react-query';
import { Wand2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateRuleRequest, RuleDto } from '@archeion/shared';

import { createRule, deleteRule, rulesQuery, setRuleEnabled } from '@/api/account/rulesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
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
	const query = useQuery(rulesQuery);
	const rules = queryStateOf(query);
	// Turning a rule on or off and deleting it fetch the list again even when they fail: it may be stale.
	const refetched = [QUERY_KEYS.rules];
	const creating = useApiMutation({ call: createRule, invalidates: refetched, failureDisplay: 'toast' });
	const toggling = useApiMutation({ call: toggledRule, invalidates: [], invalidatesEitherWay: refetched, failureDisplay: 'toast' });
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
					<RuleForm onCreate={create} />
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

function toggledRule(rule: RuleDto): ReturnType<typeof setRuleEnabled> {
	return setRuleEnabled(rule.id, !rule.isEnabled);
}
