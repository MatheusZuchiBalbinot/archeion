import { FolderInput } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import { DROP_RESULT, ICON_SIZE } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

import type { DragTarget } from './dragContext';
import selectionStyles from './selection.module.css';

type DragStatusProps = {
	readonly dragged: ReadonlyArray<NodeDto>;
	readonly target: DragTarget | null;
};

/**
 * While items are dragged, says in words what a drop would do: dragging moves them into a folder,
 * never to another place in the list. Over a folder it names it, or says why it cannot take them.
 */
export default function DragStatus({ dragged, target }: DragStatusProps): ReactElement {
	const { t } = useTranslation();
	const [first] = dragged;
	const subject = dragged.length === 1 && first !== undefined ? t('drag.named', { name: first.name }) : t('drag.items', { count: dragged.length });

	function messageOf(over: DragTarget | null): string {
		if (over === null) {
			return t('drag.status.hint', { subject });
		}

		switch (over.verdict) {
			case DROP_RESULT.accepted:
				return t('drag.status.into', { subject, folder: over.folderName });
			case DROP_RESULT.nothingToMove:
				return t('drag.status.already', { folder: over.folderName });
			case DROP_RESULT.refused:
				return t('drag.status.refused');
			default:
				return assertUnreachable(over.verdict);
		}
	}

	return (
		<div className={selectionStyles.dragStatus} data-verdict={target?.verdict} role="status">
			<FolderInput size={ICON_SIZE.md} aria-hidden="true" />
			{messageOf(target)}
		</div>
	);
}
