import { ArrowDown, ArrowRight, ArrowUp, PencilLine, Trash2, Wand2 } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { RULE_MOVE, type RuleDto, type RuleMove } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';

import styles from './RuleRow.module.css';

type RuleRowProps = {
	readonly rule: RuleDto;
	// Its place in the order: the first cannot go up, the last cannot go down.
	readonly isFirst: boolean;
	readonly isLast: boolean;
	readonly onToggle: (rule: RuleDto) => void;
	readonly onMove: (rule: RuleDto, direction: RuleMove) => void;
	readonly onEdit: (rule: RuleDto) => void;
	readonly onApply: (rule: RuleDto) => void;
	readonly onDelete: (rule: RuleDto) => void;
};

// One rule in a line: what it looks for, where it sends it, how often it did, and its switch; then
// its place in the order (buttons, not dragging), editing, applying it now and deleting it.
export default function RuleRow({ rule, isFirst, isLast, onToggle, onMove, onEdit, onApply, onDelete }: RuleRowProps): ReactElement {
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
			<div className={styles.ruleActions}>
				<IconButton
					label={t('rules.moveUp', { words: rule.nameContains })}
					icon={ArrowUp}
					isDisabled={isFirst}
					onClick={() => onMove(rule, RULE_MOVE.up)}
				/>
				<IconButton
					label={t('rules.moveDown', { words: rule.nameContains })}
					icon={ArrowDown}
					isDisabled={isLast}
					onClick={() => onMove(rule, RULE_MOVE.down)}
				/>
				<IconButton label={t('rules.edit', { words: rule.nameContains })} icon={PencilLine} onClick={() => onEdit(rule)} />
				<IconButton label={t('rules.apply', { words: rule.nameContains })} icon={Wand2} isDisabled={!rule.isEnabled} onClick={() => onApply(rule)} />
				<IconButton label={t('rules.delete', { words: rule.nameContains })} icon={Trash2} onClick={() => onDelete(rule)} />
			</div>
		</li>
	);
}
