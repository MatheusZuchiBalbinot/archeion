import { describe, expect, it } from 'vitest';

import { allowedFileTypeOf, nodeIdSchema, userIdSchema, type ExpectedContent } from '@archeion/shared';

import type { StoredFile } from '../nodes/node';
import { newStorageKey } from '../nodes/storageKey';
import { checkContent, keepsContentType } from './contentCheck';

const TEXT = new TextEncoder().encode('linha 1\nlinha 2\n');
const PHOTO: StoredFile = {
	kind: 'file',
	id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000010'),
	ownerId: userIdSchema.parse('01900000-0000-7000-8000-000000000011'),
	parentId: nodeIdSchema.parse('01900000-0000-7000-8000-000000000012'),
	name: 'foto.jpg',
	sizeBytes: 22,
	contentType: 'image/jpeg',
	storageKey: newStorageKey(),
	createdAt: new Date('2026-10-28T12:00:00Z'),
	updatedAt: new Date('2026-10-28T12:00:00Z'),
	starredAt: null,
};

function expectedFor(name: string): ExpectedContent {
	const expected = allowedFileTypeOf(name);

	if (expected === null) {
		throw new Error(`${name} has no allowed type`);
	}

	return expected;
}

describe('checkContent', () => {
	it('accepts a binary file whose magic bytes match its extension', () => {
		expect(checkContent(expectedFor('a.pdf'), { detectedMime: 'application/pdf', head: TEXT })).toEqual({
			isAccepted: true,
			contentType: 'application/pdf',
		});
	});

	it.each([
		['an executable', 'application/x-msdownload'],
		['another image type', 'image/png'],
		['no recognizable type', null],
	])('refuses a .jpg that is %s', (_case, detectedMime) => {
		expect(checkContent(expectedFor('a.jpg'), { detectedMime, head: TEXT }).isAccepted).toBe(false);
	});

	it('accepts plain UTF-8 text and stores it with its charset', () => {
		expect(checkContent(expectedFor('a.md'), { detectedMime: null, head: TEXT })).toEqual({
			isAccepted: true,
			contentType: 'text/markdown; charset=utf-8',
		});
	});

	it('accepts an empty text file', () => {
		expect(checkContent(expectedFor('a.txt'), { detectedMime: null, head: new Uint8Array() }).isAccepted).toBe(true);
	});

	it('accepts a sample that ends in the middle of a multibyte character', () => {
		const truncated = new TextEncoder().encode('ação').slice(0, -1);

		expect(checkContent(expectedFor('a.txt'), { detectedMime: null, head: truncated }).isAccepted).toBe(true);
	});

	it.each([
		['a NUL byte', Uint8Array.from([0x61, 0x00, 0x62])],
		['invalid UTF-8', Uint8Array.from([0x61, 0xc3, 0x28])],
	])('refuses text with %s', (_case, head) => {
		expect(checkContent(expectedFor('a.txt'), { detectedMime: null, head }).isAccepted).toBe(false);
	});

	it('refuses a text file whose bytes are a known binary format', () => {
		expect(checkContent(expectedFor('a.txt'), { detectedMime: 'image/png', head: TEXT }).isAccepted).toBe(false);
	});
});

describe('keepsContentType', () => {
	it.each([
		['foto.jpeg', true],
		['FOTO.JPG', true],
		['foto.png', false],
		['foto.exe', false],
		['foto', false],
	])('lets a jpeg become %s: %s', (newName, isAllowed) => {
		expect(keepsContentType(PHOTO, newName)).toBe(isAllowed);
	});
});
