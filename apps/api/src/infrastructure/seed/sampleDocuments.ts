import { strToU8, zipSync } from 'fflate';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';

// A page of a document: a title, then paragraphs (a line starting with "- " is a list item).
export type DocumentPage = {
	readonly title: string;
	readonly paragraphs: ReadonlyArray<string>;
};

// A sheet: the header row, then rows of text or numbers.
export type SheetData = {
	readonly name: string;
	readonly rows: ReadonlyArray<ReadonlyArray<string | number>>;
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 64;
const TITLE_SIZE = 18;
const BODY_SIZE = 11;
const LINE_HEIGHT = 16;
const OFFICE = 'http://schemas.openxmlformats.org';
const MAIN_DOCUMENT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const WORKBOOK = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
const WORKSHEET = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const SHARED_STRINGS = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml';

type ParagraphInput = {
	readonly page: PDFPage;
	readonly font: PDFFont;
	readonly text: string;
	readonly y: number;
};

/**
 * A real PDF, one page per entry, in Helvetica (its encoding has the Portuguese accents), with
 * the text wrapped to the page. What a reader extracts is the same text.
 */
export async function pdfDocument(title: string, pages: ReadonlyArray<DocumentPage>): Promise<Uint8Array> {
	const document = await PDFDocument.create();
	const regular = await document.embedFont(StandardFonts.Helvetica);
	const bold = await document.embedFont(StandardFonts.HelveticaBold);

	document.setTitle(title);
	document.setAuthor('Ana Souza');

	for (const [index, content] of pages.entries()) {
		const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
		let y = PAGE_HEIGHT - MARGIN;

		page.drawText(content.title, { x: MARGIN, y, size: TITLE_SIZE, font: bold, color: rgb(0.1, 0.12, 0.16) });
		y -= TITLE_SIZE * 2;

		for (const paragraph of content.paragraphs) {
			y = drawParagraph({ page, font: regular, text: paragraph, y });
		}

		page.drawText(`${title} · página ${String(index + 1)} de ${String(pages.length)}`, {
			x: MARGIN,
			y: MARGIN / 2,
			size: 8,
			font: regular,
			color: rgb(0.45, 0.47, 0.5),
		});
	}

	return document.save();
}

/**
 * A Word document: the parts Word and LibreOffice need to open it, a title in bold, then the
 * paragraphs.
 */
export function wordDocument(title: string, paragraphs: ReadonlyArray<string>): Uint8Array {
	const body = [run(title, true), ...paragraphs.map((paragraph) => run(paragraph, false))].join('');

	return zipSync({
		'[Content_Types].xml': strToU8(
			`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${MAIN_DOCUMENT}"/></Types>`,
		),
		'_rels/.rels': strToU8(relationships([['rId1', 'officeDocument/2006/relationships/officeDocument', 'word/document.xml']])),
		'word/document.xml': strToU8(
			`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${OFFICE}/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
		),
	});
}

/**
 * An Excel workbook of one or more sheets, texts in the shared strings and numbers as numbers.
 */
export function spreadsheet(sheets: ReadonlyArray<SheetData>): Uint8Array {
	const strings: string[] = [];

	// Each text once in the shared strings; a cell holds its index.
	function indexOf(text: string): number {
		const found = strings.indexOf(text);

		return found === -1 ? strings.push(text) - 1 : found;
	}

	const worksheets = sheets.map((sheet) => worksheetXml(sheet, indexOf));
	const sheetOverrides = sheets
		.map((_sheet, index) => `<Override PartName="/xl/worksheets/sheet${String(index + 1)}.xml" ContentType="${WORKSHEET}"/>`)
		.join('');
	const sheetEntries = sheets
		.map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${String(index + 1)}" r:id="rId${String(index + 1)}"/>`)
		.join('');
	const sheetLinks = sheets.map((_sheet, index): readonly [string, string, string] => [
		`rId${String(index + 1)}`,
		'officeDocument/2006/relationships/worksheet',
		`worksheets/sheet${String(index + 1)}.xml`,
	]);
	const files: Record<string, Uint8Array> = {
		'[Content_Types].xml': strToU8(
			`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${WORKBOOK}"/>${sheetOverrides}<Override PartName="/xl/sharedStrings.xml" ContentType="${SHARED_STRINGS}"/></Types>`,
		),
		'_rels/.rels': strToU8(relationships([['rId1', 'officeDocument/2006/relationships/officeDocument', 'xl/workbook.xml']])),
		'xl/workbook.xml': strToU8(
			`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${OFFICE}/spreadsheetml/2006/main" xmlns:r="${OFFICE}/officeDocument/2006/relationships"><sheets>${sheetEntries}</sheets></workbook>`,
		),
		'xl/_rels/workbook.xml.rels': strToU8(
			relationships([...sheetLinks, [`rId${String(sheets.length + 1)}`, 'officeDocument/2006/relationships/sharedStrings', 'sharedStrings.xml']]),
		),
	};

	for (const [index, xml] of worksheets.entries()) {
		files[`xl/worksheets/sheet${String(index + 1)}.xml`] = strToU8(xml);
	}

	files['xl/sharedStrings.xml'] = strToU8(
		`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="${OFFICE}/spreadsheetml/2006/main" count="${String(strings.length)}" uniqueCount="${String(strings.length)}">${strings.map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`).join('')}</sst>`,
	);

	return zipSync(files);
}

// The words of a paragraph in lines that fit the page; returns where the next paragraph starts.
function drawParagraph({ page, font, text, y }: ParagraphInput): number {
	const isItem = text.startsWith('- ');
	const indent = isItem ? 14 : 0;
	const words = (isItem ? `• ${text.slice(2)}` : text).split(' ');
	const width = PAGE_WIDTH - 2 * MARGIN - indent;
	const lines: string[] = [];
	let line = '';

	for (const word of words) {
		const candidate = line === '' ? word : `${line} ${word}`;
		const isTooWide = line !== '' && font.widthOfTextAtSize(candidate, BODY_SIZE) > width;

		if (isTooWide) {
			lines.push(line);
			line = word;
			continue;
		}

		line = candidate;
	}

	lines.push(line);

	for (const [index, line] of lines.entries()) {
		page.drawText(line, { x: MARGIN + indent, y: y - index * LINE_HEIGHT, size: BODY_SIZE, font, color: rgb(0.15, 0.16, 0.2) });
	}

	return y - lines.length * LINE_HEIGHT - (isItem ? 4 : 10);
}

function worksheetXml(sheet: SheetData, indexOf: (text: string) => number): string {
	const rows = sheet.rows.map((row, rowIndex) => {
		const cells = row.map((value, columnIndex) => {
			const reference = `${String.fromCharCode(65 + columnIndex)}${String(rowIndex + 1)}`;

			return typeof value === 'number'
				? `<c r="${reference}"><v>${String(value)}</v></c>`
				: `<c r="${reference}" t="s"><v>${String(indexOf(value))}</v></c>`;
		});

		return `<row r="${String(rowIndex + 1)}">${cells.join('')}</row>`;
	});

	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${OFFICE}/spreadsheetml/2006/main"><sheetData>${rows.join('')}</sheetData></worksheet>`;
}

function run(text: string, isBold: boolean): string {
	const properties = isBold ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : '';

	return `<w:p><w:r>${properties}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function relationships(links: ReadonlyArray<readonly [string, string, string]>): string {
	const entries = links.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`).join('');

	return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${OFFICE}/package/2006/relationships">${entries}</Relationships>`;
}

function escapeXml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
