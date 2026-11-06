import { ArrowRight, Trash2 } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { RuleDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';

import styles from './RuleRow.module.css';

type RuleRowProps = {
	readonly rule: RuleDto;
	readonly onToggle: (rule: RuleDto) => void;
	readonly onDelete: (rule: RuleDto) => void;
};

// One rule in a line: what it looks for, where it sends it, how often it did, and its switch.
export default function RuleRow({ rule, onToggle, onDelete }: RuleRowProps): ReactElement {
	const { t } = useTranslation();
	const switchId = useId();
	const summary =
		rule.fileType === null
			? t('rules.summary', { words: rule.nameContains })
			: t('rules.summaryTyped', { words: rule.nameContains, type: t(`rules.types.${rule.fileType}`).toLowerCase() });

	return (
		<li className={styles.ruleRow} data-enabled={rule.isEnabled ? '' : undefined}>
			<input
				id={switchId}
				type="checkbox"
				role="switch"
				aria-checked={rule.isEnabled}
				checked={rule.isEnabled}
				aria-label={t('rules.enabledLabel', { words: rule.nameContains })}
				onChange={() => onToggle(rule)}
			/>
			<div className={styles.ruleText}>
				<span className={styles.ruleSummary}>
					{summary}
					<ArrowRight size={ICON_SIZE.sm} aria-hidden="true" />
					<strong>{rule.destination.name}</strong>
				</span>
				<span className={styles.ruleApplied}>{t('rules.applied', { count: rule.appliedCount })}</span>
			</div>
			<IconButton label={t('rules.delete', { words: rule.nameContains })} icon={Trash2} onClick={() => onDelete(rule)} />
		</li>
	);
}
