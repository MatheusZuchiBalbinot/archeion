import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

export type PasswordProblem = 'too_short' | 'too_long' | 'common' | 'repeated' | 'contains_email';

// The local part of an address shorter than this is too often part of an ordinary word to refuse.
const MIN_EMAIL_NAME_IN_PASSWORD = 4;

// The common passwords long enough to pass the length rule, from the published lists of leaked
// passwords: the ones a guesser tries first. Lower case; the check lowers the password too.
const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
	'123456789012',
	'1234567890123',
	'12345678901234',
	'123456789123',
	'1234567891011',
	'123123123123',
	'121212121212',
	'147258369147',
	'098765432109',
	'012345678901',
	'987654321098',
	'qwertyuiop12',
	'qwertyuiop123',
	'qwertyuiopas',
	'qwertyuiopasdf',
	'qwertyuiopasdfghjkl',
	'qwertyuiop[]',
	'1qaz2wsx3edc',
	'1qaz2wsx3edc4rfv',
	'qazwsxedcrfv',
	'zaq12wsxcde3',
	'asdfghjkl123',
	'asdfghjklzxc',
	'zxcvbnmasdfg',
	'abcdefghijkl',
	'abcdefghijklm',
	'abcdefghijklmnop',
	'abc123456789',
	'abcd12345678',
	'password1234',
	'password12345',
	'password123456',
	'password123!',
	'passwordpassword',
	'password1234!',
	'p@ssw0rd1234',
	'p@ssword1234',
	'iloveyou1234',
	'iloveyouforever',
	'letmein12345',
	'welcome12345',
	'welcome123456',
	'changeme1234',
	'administrator',
	'administrator1',
	'admin1234567',
	'adminadmin123',
	'trustno1trustno1',
	'football1234',
	'baseball1234',
	'superman1234',
	'starwars1234',
	'sunshine1234',
	'princess1234',
	'monkey123456',
	'dragon123456',
	'master123456',
	'senha1234567',
	'senha12345678',
	'senhasenha123',
	'minhasenha123',
	'minhasenha1234',
	'mudar1234567',
	'mudar123456789',
	'brasil123456',
	'flamengo1234',
	'corinthians1',
	'corinthians123',
	'palmeiras123',
	'saopaulo1234',
	'eusouodono123',
	'archeion1234',
	'archeion12345',
]);

/**
 * What makes a new password unacceptable, or null when it is fine. Length first (the browser and the
 * schema check it too, this is the rule itself), then what a guesser tries first: the common ones,
 * one character over and over, and the account's own address or the name before its `@`.
 */
export function passwordProblemOf(password: string, email: string): PasswordProblem | null {
	if (password.length < MIN_PASSWORD_LENGTH) {
		return 'too_short';
	}

	if (password.length > MAX_PASSWORD_LENGTH) {
		return 'too_long';
	}

	const lowered = password.toLowerCase();

	if (COMMON_PASSWORDS.has(lowered)) {
		return 'common';
	}

	if (isOneCharacterRepeated(lowered)) {
		return 'repeated';
	}

	if (containsEmail(lowered, email.toLowerCase())) {
		return 'contains_email';
	}

	return null;
}

function isOneCharacterRepeated(password: string): boolean {
	return new Set(password).size === 1;
}

function containsEmail(password: string, email: string): boolean {
	const [name = ''] = email.split('@');
	const isNameLongEnough = name.length >= MIN_EMAIL_NAME_IN_PASSWORD;

	return password.includes(email) || (isNameLongEnough && password.includes(name));
}
