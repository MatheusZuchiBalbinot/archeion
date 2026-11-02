import { ArrowRight, Trash2 } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { RuleDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton/IconButton';

type RuleRowProps = {
	readonly rule: RuleDto;
	readonly onToggle: (rule: RuleDto) => void;
	readonly onDelete: (rule: RuleDto) => void;
};

const ICON_SIZE = 14;

// One rule in a line: what it looks for, where it sends it, how often it did, and its switch.
export default function RuleRow({ rule, onToggle, onDelete }: RuleRowProps): ReactElement {
	const { t } = useTranslation();
	const switchId = useId();
	const summary =
		rule.fileType === null
			? t('rules.summary', { words: rule.nameContains })
			: t('rules.summaryTyped', { words: rule.nameContains, type: t(`rules.types.${rule.fileType}`).toLowerCase() });

	return (
		<li className="rule-row" data-enabled={rule.isEnabled ? '' : undefined}>
			<input
				id={switchId}
				type="checkbox"
				role="switch"
				aria-checked={rule.isEnabled}
				checked={rule.isEnabled}
				aria-label={t('rules.enabledLabel', { words: rule.nameContains })}
				onChange={() => onToggle(rule)}
			/>
			<div className="rule-text">
				<span className="rule-summary">
					{summary}
					<ArrowRight size={ICON_SIZE} aria-hidden="true" />
					<strong>{rule.destination.name}</strong>
				</span>
				<span className="rule-applied">{t('rules.applied', { count: rule.appliedCount })}</span>
			</div>
			<IconButton label={t('rules.delete', { words: rule.nameContains })} icon={Trash2} onClick={() => onDelete(rule)} />
		</li>
	);
}
