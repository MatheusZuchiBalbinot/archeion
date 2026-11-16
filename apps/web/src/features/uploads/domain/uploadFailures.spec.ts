import { describe, expect, it } from 'vitest';

import { checkBeforeUpload } from './uploadFailures';

function fileNamed(name: string): File {
	return new File(['bytes'], name);
}

describe('checkBeforeUpload', () => {
	it('refuses a name of no known type where download-only files are off', () => {
		expect(checkBeforeUpload(fileNamed('pagina.html'), false)).toBe('typeNotAllowed');
		expect(checkBeforeUpload(fileNamed('relatorio.pdf'), false)).toBeNull();
	});

	it('lets a name of any type go to the API where download-only files are on', () => {
		expect(checkBeforeUpload(fileNamed('pagina.html'), true)).toBeNull();
		expect(checkBeforeUpload(fileNamed('sem-extensao'), true)).toBeNull();
	});
});
