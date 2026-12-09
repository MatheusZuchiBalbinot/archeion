import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { folderColorSchema, type FolderColor, type FolderDto } from '@archeion/shared';

import Dialog from '@/components/ui/overlays/dialog/Dialog';

import styles from './FolderColorDialog.module.css';

type FolderColorDialogProps = {
	readonly folder: FolderDto;
	readonly onApply: (color: FolderColor | null) => void;
	readonly onClose: () => void;
};

const NO_COLOR = 'none';

/**
 * Native radio buttons: one Tab stop, arrows to move, and every swatch has its color's name, so color is never the only
 * cue.
 */
export default function FolderColorDialog({ folder, onApply, onClose }: FolderColorDialogProps): ReactElement {
	const { t } = useTranslation();
	const groupName = useId();
	const [picked, setPicked] = useState<FolderColor | null>(folder.color);
	const options: ReadonlyArray<FolderColor | null> = [null, ...folderColorSchema.options];

	return (
		<Dialog title={t('folderColor.title', { name: folder.name })} onClose={onClose}>
			<fieldset className={styles.colorOptions}>
				<legend className="visually-hidden">{t('folderColor.legend')}</legend>
				{options.map((color) => (
					<label key={color ?? NO_COLOR} className={styles.colorOption} data-color={color ?? undefined}>
						<input type="radio" name={groupName} checked={picked === color} onChange={() => setPicked(color)} />
						<span className={styles.colorSwatch} aria-hidden="true" />
						{t(`folderColor.colors.${color ?? NO_COLOR}`)}
					</label>
				))}
			</fieldset>
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.nameDialog.cancel')}
				</button>
				<button type="button" className="button" onClick={() => onApply(picked)}>
					{t('folderColor.apply')}
				</button>
			</div>
		</Dialog>
	);
}
