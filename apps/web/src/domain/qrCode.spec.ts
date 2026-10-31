import { describe, expect, it } from 'vitest';

import { qrCodeOf } from './qrCode';

const QUIET_ZONE = 2;

describe('qrCodeOf', () => {
	it('draws a square code with its quiet border, larger for a longer link', () => {
		const short = qrCodeOf('https://a.b/s/x');
		const long = qrCodeOf(`https://archeion.example/s/${'a'.repeat(120)}`);

		const sideOf = (size: number): number => size - 2 * QUIET_ZONE;

		// A QR code's side is 17 + 4 × its version, in modules.
		expect((sideOf(short.size) - 17) % 4).toBe(0);
		expect(long.size).toBeGreaterThan(short.size);
	});

	it('leaves the quiet border empty and starts the finder pattern right inside it', () => {
		const { path } = qrCodeOf('https://a.b/s/x');

		expect(path).not.toMatch(/M[01] /);
		expect(path.startsWith('M2 2h1v1h-1z')).toBe(true);
	});

	it('gives the same code for the same link', () => {
		expect(qrCodeOf('https://a.b/u/1')).toEqual(qrCodeOf('https://a.b/u/1'));
	});
});
