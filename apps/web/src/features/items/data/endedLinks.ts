import type { TFunction } from 'i18next';

// Going to the trash ends the links of what went, and neither "Undo" nor a restore brings them
// back: the toasts say so, since the person may have sent those links to someone.

export function withLinksEnded(message: string, revokedLinkCount: number, t: TFunction): string {
	if (revokedLinkCount === 0) {
		return message;
	}

	return `${message} ${t('trash.toasts.linksEnded', { count: revokedLinkCount })}`;
}

export function withLinksStayingEnded(message: string, revokedLinkCount: number, t: TFunction): string {
	if (revokedLinkCount === 0) {
		return message;
	}

	return `${message} ${t('trash.toasts.linksStayEnded', { count: revokedLinkCount })}`;
}
