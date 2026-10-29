import { describe, expect, it } from 'vitest';

import { folderKeyOf, planFolderUpload } from './folderUploadPlan';

describe('planFolderUpload', () => {
	it('creates each folder once, parents first, and puts each file in its folder', () => {
		const plan = planFolderUpload([
			{ file: 'a', relativePath: 'Fotos/2024/praia.png' },
			{ file: 'b', relativePath: 'Fotos/capa.png' },
			{ file: 'c', relativePath: 'Fotos/2024/serra.png' },
			{ file: 'd', relativePath: 'Fotos/2023/neve.png' },
		]);

		expect(plan.folders).toEqual([['Fotos'], ['Fotos', '2024'], ['Fotos', '2023']]);
		expect(plan.filesByFolder.get(folderKeyOf(['Fotos', '2024']))).toEqual(['a', 'c']);
		expect(plan.filesByFolder.get(folderKeyOf(['Fotos']))).toEqual(['b']);
	});

	it('keeps loose files in the destination and ignores empty segments', () => {
		const plan = planFolderUpload([
			{ file: 'a', relativePath: 'solto.txt' },
			{ file: 'b', relativePath: '/Docs//nota.md' },
		]);

		expect(plan.folders).toEqual([['Docs']]);
		expect(plan.filesByFolder.get('')).toEqual(['a']);
		expect(plan.filesByFolder.get('Docs')).toEqual(['b']);
	});
});
