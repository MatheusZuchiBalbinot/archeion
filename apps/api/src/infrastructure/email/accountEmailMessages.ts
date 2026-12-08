import { ACCOUNT_LINK_TOKEN_PARAM, WEB_ROUTES, type Language } from '@archeion/shared';

import type { AccountEmail } from '../../application/auth/accountMailer';
import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import { assertUnreachable } from '../../lib/assertUnreachable';

// What an account email says: plain text only, so nothing in it is ever read as markup.
export type AccountEmailMessage = {
	readonly subject: string;
	readonly text: string;
};

type Wording = {
	readonly confirmEmail: (link: string) => AccountEmailMessage;
	readonly addressInUse: (signInLink: string, resetLink: string) => AccountEmailMessage;
	readonly resetPassword: (link: string) => AccountEmailMessage;
	readonly confirmNewEmail: (link: string) => AccountEmailMessage;
	readonly emailChanged: (newEmail: string) => AccountEmailMessage;
	readonly passwordChanged: (resetLink: string) => AccountEmailMessage;
};

const SIGNATURE = '— Archeion';

const WORDING: Readonly<Record<Language, Wording>> = {
	'pt-BR': {
		confirmEmail: (link) => ({
			subject: 'Confirme seu e-mail no Archeion',
			text: lines(
				'Olá!',
				'Para terminar de criar sua conta no Archeion, abra o link abaixo. Ele vale por 24 horas.',
				link,
				'Se não foi você que pediu, ignore este e-mail: sem a confirmação, nenhuma conta é criada.',
			),
		}),
		addressInUse: (signInLink, resetLink) => ({
			subject: 'Este e-mail já tem uma conta no Archeion',
			text: lines(
				'Olá!',
				'Alguém tentou usar este endereço para uma conta nova no Archeion, mas ele já tem uma.',
				`Se foi você, é só entrar: ${signInLink}`,
				`Esqueceu a senha? Escolha outra aqui: ${resetLink}`,
				'Se não foi você, ignore este e-mail: nada mudou na sua conta.',
			),
		}),
		resetPassword: (link) => ({
			subject: 'Escolha uma nova senha no Archeion',
			text: lines(
				'Olá!',
				'Recebemos um pedido para trocar a senha da sua conta. Abra o link abaixo para escolher outra; ele vale por 30 minutos e funciona uma vez só.',
				link,
				'Ao trocar a senha, todas as sessões abertas da conta são encerradas.',
				'Se não foi você que pediu, ignore este e-mail: a senha atual continua valendo.',
			),
		}),
		confirmNewEmail: (link) => ({
			subject: 'Confirme o novo e-mail da sua conta no Archeion',
			text: lines(
				'Olá!',
				'Para a sua conta no Archeion passar a usar este endereço, abra o link abaixo. Ele vale por 1 hora.',
				link,
				'Se não foi você que pediu, ignore este e-mail: nada muda até o link ser aberto.',
			),
		}),
		emailChanged: (newEmail) => ({
			subject: 'O e-mail da sua conta no Archeion mudou',
			text: lines(
				'Olá!',
				`A sua conta no Archeion passou a usar o endereço ${newEmail}. Daqui em diante, entre com ele.`,
				'Se não foi você, entre com o endereço novo e a sua senha e troque a senha, ou escolha uma nova pelo endereço novo.',
			),
		}),
		passwordChanged: (resetLink) => ({
			subject: 'A senha da sua conta no Archeion mudou',
			text: lines(
				'Olá!',
				'A senha da sua conta no Archeion acabou de ser trocada, e as outras sessões abertas foram encerradas.',
				`Se não foi você, escolha uma nova senha agora por este endereço: ${resetLink}`,
				'Se foi você, não precisa fazer nada.',
			),
		}),
	},
	en: {
		confirmEmail: (link) => ({
			subject: 'Confirm your email for Archeion',
			text: lines(
				'Hello!',
				'To finish creating your Archeion account, open the link below. It works for 24 hours.',
				link,
				'If you did not ask for this, ignore this email: without the confirmation, no account is created.',
			),
		}),
		addressInUse: (signInLink, resetLink) => ({
			subject: 'This email already has an Archeion account',
			text: lines(
				'Hello!',
				'Someone tried to use this address for a new Archeion account, but it already has one.',
				`If it was you, just sign in: ${signInLink}`,
				`Forgot your password? Choose a new one here: ${resetLink}`,
				'If it was not you, ignore this email: nothing changed in your account.',
			),
		}),
		resetPassword: (link) => ({
			subject: 'Choose a new password for Archeion',
			text: lines(
				'Hello!',
				'We got a request to change the password of your account. Open the link below to choose a new one; it works for 30 minutes, once.',
				link,
				'Changing the password ends every open session of the account.',
				'If you did not ask for this, ignore this email: your current password still works.',
			),
		}),
		confirmNewEmail: (link) => ({
			subject: 'Confirm the new email of your Archeion account',
			text: lines(
				'Hello!',
				'For your Archeion account to use this address from now on, open the link below. It works for 1 hour.',
				link,
				'If you did not ask for this, ignore this email: nothing changes until the link is opened.',
			),
		}),
		emailChanged: (newEmail) => ({
			subject: 'The email of your Archeion account changed',
			text: lines(
				'Hello!',
				`Your Archeion account now uses the address ${newEmail}. Sign in with it from now on.`,
				'If it was not you, sign in with the new address and your password and change the password, or choose a new one through the new address.',
			),
		}),
		passwordChanged: (resetLink) => ({
			subject: 'The password of your Archeion account changed',
			text: lines(
				'Hello!',
				'The password of your Archeion account was just changed, and the other open sessions were ended.',
				`If it was not you, choose a new password now through this address: ${resetLink}`,
				'If it was you, there is nothing to do.',
			),
		}),
	},
};

/**
 * The subject and the text of an account email, in the person's language. The token goes in the
 * link's fragment (`#token=…`), which a browser never sends to a server.
 */
export function accountEmailMessage(email: AccountEmail, appOrigin: string): AccountEmailMessage {
	const wording = WORDING[email.language];

	switch (email.kind) {
		case ACCOUNT_EMAIL_KIND.confirm_email:
			return wording.confirmEmail(tokenLink(appOrigin, WEB_ROUTES.verifyEmail, email.token));
		case ACCOUNT_EMAIL_KIND.address_in_use:
			return wording.addressInUse(pageLink(appOrigin, WEB_ROUTES.signIn), pageLink(appOrigin, WEB_ROUTES.forgotPassword));
		case ACCOUNT_EMAIL_KIND.reset_password:
			return wording.resetPassword(tokenLink(appOrigin, WEB_ROUTES.resetPassword, email.token));
		case ACCOUNT_EMAIL_KIND.confirm_new_email:
			return wording.confirmNewEmail(tokenLink(appOrigin, WEB_ROUTES.confirmEmail, email.token));
		case ACCOUNT_EMAIL_KIND.email_changed:
			return wording.emailChanged(email.newEmail);
		case ACCOUNT_EMAIL_KIND.password_changed:
			return wording.passwordChanged(pageLink(appOrigin, WEB_ROUTES.forgotPassword));
		default:
			return assertUnreachable(email);
	}
}

function pageLink(appOrigin: string, route: string): string {
	return new URL(route, appOrigin).href;
}

function tokenLink(appOrigin: string, route: string, token: string): string {
	const fragment = new URLSearchParams({ [ACCOUNT_LINK_TOKEN_PARAM]: token }).toString();

	return `${pageLink(appOrigin, route)}#${fragment}`;
}

function lines(...paragraphs: ReadonlyArray<string>): string {
	return [...paragraphs, SIGNATURE].join('\n\n');
}
