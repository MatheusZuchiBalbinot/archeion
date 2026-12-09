import type { SummaryLanguage } from '@archeion/shared';

import type { ExtractedFields } from '../../application/documents/extractedFields';

/**
 * What the model would read from the sample files, written by the seed alone so Documentos and the
 * summaries show something on a server without a model. Both are kept for the file's content, so a
 * new version leaves them behind, as it would a real reading.
 */
export const SAMPLE_FIELDS: ReadonlyMap<string, ExtractedFields> = new Map([
	[
		'Nota fiscal - geladeira.pdf',
		{
			documentKind: 'invoice',
			amountCents: 429_900,
			currency: 'BRL',
			documentDate: '2026-07-22',
			dueDate: null,
			counterparty: 'Casa & Lar Eletrodomésticos S.A.',
		},
	],
	[
		'Nota fiscal - notebook.pdf',
		{
			documentKind: 'invoice',
			amountCents: 887_980,
			currency: 'BRL',
			documentDate: '2026-05-18',
			dueDate: null,
			counterparty: 'TechMais Comércio Ltda.',
		},
	],
	[
		'Nota fiscal - celular.pdf',
		{
			documentKind: 'invoice',
			amountCents: 389_900,
			currency: 'BRL',
			documentDate: '2026-10-29',
			dueDate: null,
			counterparty: null,
		},
	],
	[
		'IRPF 2026 - recibo de entrega.pdf',
		{
			documentKind: 'receipt',
			amountCents: 183_247,
			currency: 'BRL',
			documentDate: '2026-04-22',
			dueDate: null,
			counterparty: 'Receita Federal',
		},
	],
	[
		'Contrato de aluguel.pdf',
		{
			documentKind: 'contract',
			amountCents: 320_000,
			currency: 'BRL',
			documentDate: '2026-01-01',
			dueDate: null,
			counterparty: 'Roberto Almeida',
		},
	],
	[
		'Contrato de trabalho - Lumen.pdf',
		{
			documentKind: 'contract',
			amountCents: 980_000,
			currency: 'BRL',
			documentDate: null,
			dueDate: null,
			counterparty: 'Lumen Tecnologia Ltda.',
		},
	],
	[
		'Holerite setembro 2026.pdf',
		{
			documentKind: 'statement',
			amountCents: 914_197,
			currency: 'BRL',
			documentDate: '2026-09-30',
			dueDate: null,
			counterparty: 'Lumen Tecnologia Ltda.',
		},
	],
	[
		'Extrato outubro.csv',
		{
			documentKind: 'statement',
			amountCents: null,
			currency: 'BRL',
			documentDate: '2026-10-31',
			dueDate: null,
			counterparty: null,
		},
	],
]);

export const SAMPLE_SUMMARIES: ReadonlyMap<string, Readonly<Record<SummaryLanguage, string>>> = new Map([
	[
		'Contrato de aluguel.pdf',
		{
			'pt-BR':
				'Locação do apartamento 52 da Rua das Laranjeiras, em Pinheiros, de janeiro de 2026 a junho de 2028. O aluguel é de R$ 3.200,00, vence todo dia 5 e é reajustado pelo IPCA; a caução foi de três aluguéis. Sair antes do prazo custa até três aluguéis de multa, salvo transferência de emprego para outra cidade.',
			en: 'Lease of apartment 52 at Rua das Laranjeiras, Pinheiros, from January 2026 to June 2028. Rent is R$ 3,200.00, due on the 5th and adjusted yearly by IPCA; the deposit was three months. Leaving early costs up to three months of rent, unless a job moves the tenant to another city.',
		},
	],
	[
		'Roteiro Lisboa 2025.md',
		{
			'pt-BR':
				'Roteiro de cinco dias em Lisboa: Belém no primeiro dia (Jerónimos cedo, pastéis e a torre ao pôr do sol), Alfama no segundo, com castelo, miradouro e fado, e Sintra no terceiro, de trem a partir do Rossio.',
			en: 'A five-day plan for Lisbon: Belém on day one (Jerónimos early, the custard tarts and the tower at sunset), Alfama on day two, with the castle, a viewpoint and fado, and Sintra on day three, by train from Rossio.',
		},
	],
	[
		'Ata de reunião 2026-10-14.md',
		{
			'pt-BR':
				'Planejamento do quarto trimestre: o painel de vendas passa a atualizar de hora em hora, Rafael cuida da migração para o Postgres 18 e o orçamento de 2027 fecha até 15 de novembro. Pendentes: Ana documenta os relatórios e Júlia levanta o custo do armazenamento.',
			en: 'Fourth-quarter planning: the sales dashboard moves to hourly updates, Rafael takes the move to Postgres 18 and the 2027 budget closes by November 15. Open: Ana documents the reports and Júlia prices the new storage.',
		},
	],
	[
		'Carta de apresentação - Ana Souza.docx',
		{
			'pt-BR':
				'Carta de Ana Souza à Aurora Logística, candidatando-se a Coordenadora de Dados. Destaca os quatro anos na Lumen com painéis de vendas e previsão de demanda, o atraso dos relatórios reduzido de um dia para uma hora e a governança dos dados de clientes.',
			en: 'Ana Souza’s letter to Aurora Logística, applying for Data Coordinator. It points to four years at Lumen on sales dashboards and demand forecasts, report delays cut from a day to an hour, and the governance of customer data.',
		},
	],
]);
