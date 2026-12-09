import type { DocumentPage, SheetData } from './sampleDocuments';
import type { Palette, PhotoSpec } from './samplePhotos';

// A file of the sample drive, by what makes it, and how many days ago it last changed.
export type SeedFile =
	| { readonly kind: 'text'; readonly name: string; readonly text: string; readonly daysAgo: number }
	| {
			readonly kind: 'pdf';
			readonly name: string;
			readonly title: string;
			readonly pages: ReadonlyArray<DocumentPage>;
			readonly daysAgo: number;
	  }
	| {
			readonly kind: 'word';
			readonly name: string;
			readonly title: string;
			readonly paragraphs: ReadonlyArray<string>;
			readonly daysAgo: number;
	  }
	| {
			readonly kind: 'sheet';
			readonly name: string;
			readonly sheets: ReadonlyArray<SheetData>;
			readonly daysAgo: number;
	  }
	| { readonly kind: 'photo'; readonly name: string; readonly photo: PhotoSpec; readonly daysAgo: number };

export type SeedFolder = {
	readonly name: string;
	readonly folders: ReadonlyArray<SeedFolder>;
	readonly files: ReadonlyArray<SeedFile>;
};

const SUNSET: Palette = {
	skyTop: [52, 64, 140],
	skyHorizon: [250, 160, 90],
	sun: [255, 236, 190],
	farHills: [120, 74, 112],
	nearHills: [42, 30, 52],
	water: [28, 48, 92],
};
const MORNING: Palette = {
	skyTop: [96, 160, 230],
	skyHorizon: [210, 232, 248],
	sun: [255, 250, 225],
	farHills: [120, 150, 170],
	nearHills: [52, 92, 70],
	water: [40, 110, 150],
};
const GOLDEN: Palette = {
	skyTop: [120, 150, 210],
	skyHorizon: [255, 210, 140],
	sun: [255, 245, 200],
	farHills: [150, 130, 120],
	nearHills: [70, 80, 50],
	water: null,
};
const MIST: Palette = {
	skyTop: [150, 170, 190],
	skyHorizon: [220, 225, 228],
	sun: [250, 250, 245],
	farHills: [140, 155, 165],
	nearHills: [60, 85, 75],
	water: null,
};
const NIGHT: Palette = {
	skyTop: [10, 14, 40],
	skyHorizon: [60, 50, 110],
	sun: [240, 240, 255],
	farHills: [30, 30, 60],
	nearHills: [12, 12, 28],
	water: [16, 20, 50],
};

const COVER_LETTER = [
	'São Paulo, 28 de outubro de 2026.',
	'À equipe de Dados da Aurora Logística.',
	'Prezados,',
	'Escrevo para me candidatar à vaga de Coordenadora de Dados. Há quatro anos na Lumen Tecnologia, cuido dos painéis de vendas e dos modelos de previsão de demanda usados por toda a área comercial.',
	'Nesse período, reduzi de um dia para uma hora o atraso dos relatórios de vendas e montei com a equipe de Carla Mendes a governança dos dados de clientes.',
	'Gostaria de levar essa experiência para a operação da Aurora e fico à disposição para conversarmos.',
	'Atenciosamente,',
	'Ana Souza',
];

export const SAMPLE_DRIVE: ReadonlyArray<SeedFolder> = [
	{
		name: 'Trabalho',
		folders: [
			{
				name: 'RH',
				folders: [],
				files: [
					// The same name twice: the first becomes the earlier version of the second.
					{
						kind: 'word',
						name: 'Carta de apresentação - Ana Souza.docx',
						title: 'Carta de apresentação (rascunho)',
						paragraphs: ['Escrevo para me candidatar à vaga de Coordenadora de Dados.', 'Experiência a detalhar.'],
						daysAgo: 5,
					},
					{
						kind: 'word',
						name: 'Carta de apresentação - Ana Souza.docx',
						title: 'Carta de apresentação',
						paragraphs: COVER_LETTER,
						daysAgo: 3,
					},
					{
						kind: 'pdf',
						name: 'Contrato de trabalho - Lumen.pdf',
						title: 'Contrato individual de trabalho',
						daysAgo: 1680,
						pages: [
							{
								title: 'Contrato individual de trabalho',
								paragraphs: [
									'Pelo presente instrumento, Lumen Tecnologia Ltda., CNPJ 12.345.678/0001-90, doravante EMPREGADORA, e Ana Souza, doravante EMPREGADA, celebram este contrato de trabalho por prazo indeterminado.',
									'Cláusula 1 — A EMPREGADA exercerá a função de Analista de Dados, com jornada de 40 horas semanais, de segunda a sexta-feira.',
									'Cláusula 2 — O salário mensal bruto será de R$ 9.800,00, pago até o quinto dia útil de cada mês.',
								],
							},
							{
								title: 'Benefícios e férias',
								paragraphs: [
									'- Vale-refeição de R$ 45,00 por dia útil.',
									'- Plano de saúde e odontológico, extensivo a dependentes.',
									'- Auxílio home office de R$ 150,00 mensais.',
									'Cláusula 5 — As férias de 30 dias poderão ser divididas em até três períodos, nos termos do artigo 134 da CLT.',
								],
							},
							{
								title: 'Rescisão',
								paragraphs: [
									'Cláusula 8 — Em caso de pedido de demissão, a EMPREGADA deverá cumprir aviso prévio de 30 dias ou indenizar o período correspondente.',
									'Cláusula 9 — A EMPREGADA se compromete a manter sigilo sobre informações confidenciais por 2 anos após o desligamento.',
								],
							},
						],
					},
					{
						kind: 'pdf',
						name: 'Holerite setembro 2026.pdf',
						title: 'Demonstrativo de pagamento',
						daysAgo: 30,
						pages: [
							{
								title: 'Demonstrativo de pagamento — setembro de 2026',
								paragraphs: [
									'Empregada: Ana Souza · Matrícula 2207 · Analista de Dados Sênior',
									'- Salário base: R$ 12.400,00',
									'- INSS: -R$ 951,63',
									'- IRRF: -R$ 2.207,40',
									'- Vale-refeição: -R$ 99,00',
									'Líquido a receber: R$ 9.141,97',
								],
							},
						],
					},
				],
			},
			{
				name: 'Projetos',
				folders: [],
				files: [
					{
						kind: 'text',
						name: 'Ata de reunião 2026-10-14.md',
						daysAgo: 17,
						text: '# Ata — reunião de planejamento do Q4\n\n**Data:** 14/10/2026 · **Presentes:** Ana, Carla, Rafael, Júlia\n\n## Decisões\n\n- O painel de vendas passa a atualizar de hora em hora.\n- Rafael assume a migração do banco para o Postgres 18.\n- O orçamento de 2027 fecha até 15 de novembro.\n\n## Pendências\n\n1. Ana: documentar os relatórios antes de sair de férias.\n2. Júlia: levantar o custo do novo armazenamento na AWS.\n',
					},
					{
						kind: 'sheet',
						name: 'Cronograma Q4.xlsx',
						daysAgo: 12,
						sheets: [
							{
								name: 'Cronograma',
								rows: [
									['Entrega', 'Responsável', 'Prazo', 'Status'],
									['Painel de vendas por hora', 'Ana', '2026-10-30', 'Feito'],
									['Migração para Postgres 18', 'Rafael', '2026-11-20', 'Em andamento'],
									['Orçamento 2027', 'Carla', '2026-11-15', 'Em andamento'],
									['Custos de armazenamento', 'Júlia', '2026-11-05', 'A fazer'],
								],
							},
						],
					},
					{
						kind: 'text',
						name: 'Ideias para o painel.txt',
						daysAgo: 240,
						text: 'Ideias soltas para o painel de vendas:\n- filtro por região\n- comparação com o mesmo mês do ano anterior\n- alerta quando a meta diária ficar 20% abaixo\n',
					},
				],
			},
		],
		files: [
			{
				kind: 'sheet',
				name: 'Orçamento 2027.xlsx',
				daysAgo: 6,
				sheets: [
					{
						name: 'Orçamento',
						rows: [
							['Área', 'Trimestre 1', 'Trimestre 2', 'Trimestre 3', 'Trimestre 4'],
							['Infraestrutura', 42000, 42000, 45000, 48000],
							['Licenças', 18500, 18500, 18500, 19200],
							['Treinamentos', 6000, 9000, 4000, 12000],
							['Eventos', 0, 15000, 0, 22000],
						],
					},
				],
			},
		],
	},
	{
		name: 'Finanças',
		folders: [
			{
				name: '2026',
				folders: [],
				files: [
					{
						kind: 'pdf',
						name: 'Nota fiscal - geladeira.pdf',
						title: 'NF-e 000.482.913',
						daysAgo: 95,
						pages: [
							{
								title: 'Nota fiscal eletrônica nº 000.482.913',
								paragraphs: [
									'Emitente: Casa & Lar Eletrodomésticos S.A. · CNPJ 98.765.432/0001-10',
									'Destinatária: Ana Souza · Rua das Laranjeiras, 120, ap. 52 — São Paulo/SP',
									'- 1 x Geladeira frost free 480 L inox — R$ 4.299,00',
									'- Frete — R$ 0,00',
									'Valor total: R$ 4.299,00 · Pagamento: cartão de crédito em 10 vezes',
									'Garantia do fabricante: 12 meses a partir da data de emissão (22/07/2026).',
								],
							},
						],
					},
					{
						kind: 'pdf',
						name: 'Nota fiscal - notebook.pdf',
						title: 'NF-e 001.209.556',
						daysAgo: 160,
						pages: [
							{
								title: 'Nota fiscal eletrônica nº 001.209.556',
								paragraphs: [
									'Emitente: TechMais Comércio Ltda. · CNPJ 11.222.333/0001-44',
									'- 1 x Notebook 14" 32 GB RAM 1 TB SSD — R$ 8.749,90',
									'- 1 x Mouse sem fio — R$ 129,90',
									'Valor total: R$ 8.879,80 · Emitida em 18/05/2026',
								],
							},
						],
					},
					{
						kind: 'text',
						name: 'Extrato outubro.csv',
						daysAgo: 1,
						text: 'data;descrição;categoria;valor\n2026-10-01;Aluguel outubro;Moradia;-3200,00\n2026-10-03;Mercado Pinheiros;Alimentação;-487,35\n2026-10-05;Salário Lumen;Renda;9141,97\n2026-10-08;Conta de luz;Moradia;-212,40\n2026-10-12;Farmácia;Saúde;-96,80\n2026-10-15;Internet fibra;Moradia;-119,90\n2026-10-18;Cinema;Lazer;-64,00\n2026-10-22;Parcela geladeira 4/10;Casa;-429,90\n2026-10-27;Restaurante;Alimentação;-158,20\n',
					},
				],
			},
			{
				name: 'Impostos',
				folders: [],
				files: [
					{
						kind: 'pdf',
						name: 'IRPF 2026 - recibo de entrega.pdf',
						title: 'Recibo de entrega IRPF 2026',
						daysAgo: 190,
						pages: [
							{
								title: 'Recibo de entrega da declaração — IRPF 2026',
								paragraphs: [
									'Contribuinte: Ana Souza · CPF 123.456.789-00',
									'Declaração entregue em 22/04/2026 às 21:14.',
									'Resultado: imposto a restituir de R$ 1.832,47, no 2º lote.',
								],
							},
						],
					},
				],
			},
		],
		files: [],
	},
	{
		name: 'Casa',
		folders: [
			{
				name: 'Receitas',
				folders: [],
				files: [
					{
						kind: 'text',
						name: 'Bolo de cenoura da vó.md',
						daysAgo: 400,
						text: '# Bolo de cenoura da vó\n\n## Massa\n\n- 3 cenouras médias\n- 4 ovos\n- 1 xícara de óleo\n- 2 xícaras de açúcar\n- 2 xícaras de farinha de trigo\n- 1 colher (sopa) de fermento\n\nBata no liquidificador as cenouras, os ovos e o óleo. Misture com o açúcar e a farinha, e por último o fermento. Forno a 180 °C por **40 minutos**.\n\n## Cobertura\n\n- 1 xícara de chocolate em pó\n- 1 colher de manteiga\n- 3 colheres de leite\n',
					},
				],
			},
		],
		files: [
			{
				kind: 'pdf',
				name: 'Contrato de aluguel.pdf',
				title: 'Contrato de locação residencial',
				daysAgo: 300,
				pages: [
					{
						title: 'Contrato de locação residencial',
						paragraphs: [
							'Locador: Roberto Almeida · Locatária: Ana Souza.',
							'Imóvel: apartamento 52 da Rua das Laranjeiras, 120 — Pinheiros, São Paulo/SP.',
							'Prazo: 30 meses, de 1º de janeiro de 2026 a 30 de junho de 2028.',
						],
					},
					{
						title: 'Valor e reajuste',
						paragraphs: [
							'O aluguel mensal é de R$ 3.200,00, com vencimento todo dia 5, reajustado anualmente pelo IPCA.',
							'A locatária pagou caução de R$ 9.600,00, equivalente a três aluguéis, a ser devolvida corrigida ao fim da locação.',
						],
					},
					{
						title: 'Rescisão e multa',
						paragraphs: [
							'A devolução do imóvel antes do prazo implica multa de três aluguéis, proporcional ao tempo restante do contrato (art. 4º da Lei 8.245/91).',
							'A locatária fica dispensada da multa em caso de transferência de emprego para outra cidade, com aviso de 30 dias.',
						],
					},
				],
			},
			{ kind: 'text', name: 'Lista de compras.txt', daysAgo: 1, text: 'Mercado:\n- pão integral\n- café\n- leite\n' },
			{
				kind: 'text',
				name: 'Lista de compras.txt',
				daysAgo: 0,
				text: 'Mercado:\n- pão integral\n- café\n- leite sem lactose\n- tomates\n- ração do Bolota\n- pilhas AA\n',
			},
		],
	},
	{
		name: 'Fotos',
		folders: [
			{
				name: 'Lisboa 2025',
				folders: [],
				files: [
					{
						kind: 'photo',
						name: 'Belém ao pôr do sol.png',
						daysAgo: 470,
						photo: { palette: SUNSET, sunAt: [0.7, 0.5], seed: 1, takenAt: '2025:07:14 19:42:00' },
					},
					{
						kind: 'photo',
						name: 'Alfama de manhã.png',
						daysAgo: 470,
						photo: { palette: MORNING, sunAt: [0.25, 0.2], seed: 4, takenAt: '2025:07:15 08:10:00' },
					},
					{
						kind: 'photo',
						name: 'Cascais.png',
						daysAgo: 469,
						photo: { palette: GOLDEN, sunAt: [0.5, 0.35], seed: 7, takenAt: '2025:07:16 17:05:00' },
					},
					{
						kind: 'photo',
						name: 'Tejo à noite.png',
						daysAgo: 469,
						photo: { palette: NIGHT, sunAt: [0.8, 0.2], seed: 9, takenAt: '2025:07:16 22:30:00' },
					},
				],
			},
			{
				name: 'Serra da Mantiqueira',
				folders: [],
				files: [
					{
						kind: 'photo',
						name: 'Neblina no vale.png',
						daysAgo: 150,
						photo: { palette: MIST, sunAt: [0.3, 0.3], seed: 2, takenAt: '2026:06:06 06:45:00' },
					},
					{
						kind: 'photo',
						name: 'Pico dos Marins.png',
						daysAgo: 150,
						photo: { palette: MORNING, sunAt: [0.6, 0.15], seed: 5, takenAt: '2026:06:06 11:20:00' },
					},
					{
						kind: 'photo',
						name: 'Fim de tarde na serra.png',
						daysAgo: 149,
						photo: { palette: GOLDEN, sunAt: [0.15, 0.45], seed: 11, takenAt: '2026:06:07 17:40:00' },
					},
				],
			},
		],
		files: [],
	},
];

// Straight in My files: what a person keeps at hand.
export const SAMPLE_ROOT_FILES: ReadonlyArray<SeedFile> = [
	{
		kind: 'text',
		name: 'Roteiro Lisboa 2025.md',
		daysAgo: 480,
		text: '# Lisboa — roteiro de 5 dias\n\n## Dia 1 · Belém\n\n- Mosteiro dos Jerónimos (chegar às **10h**, a fila cresce rápido)\n- Pastéis de Belém\n- Torre de Belém ao pôr do sol\n\n## Dia 2 · Alfama\n\n- Castelo de São Jorge\n- Miradouro de Santa Luzia\n- Jantar com fado na Rua dos Remédios\n\n## Dia 3 · Sintra\n\nTrem a partir do Rossio, 40 minutos. Palácio da Pena e Quinta da Regaleira.\n\n[Mapa do metrô](https://www.metrolisboa.pt)\n',
	},
	{
		kind: 'pdf',
		name: 'Currículo - Ana Souza.pdf',
		title: 'Currículo',
		daysAgo: 20,
		pages: [
			{
				title: 'Ana Souza — Analista de Dados Sênior',
				paragraphs: [
					'São Paulo · ana.souza@email.com · linkedin.com/in/anasouza',
					'Experiência',
					'- Lumen Tecnologia (2022–2026): painéis de vendas, modelos de previsão de demanda e governança de dados.',
					'- Grupo Vértice (2019–2022): automação de relatórios financeiros em Python e SQL.',
					'Formação',
					'- Estatística — Universidade de São Paulo (2018).',
					'Idiomas: inglês fluente, espanhol intermediário.',
				],
			},
		],
	},
	{
		kind: 'text',
		name: 'Lembretes.txt',
		daysAgo: 600,
		text: 'Renovar o passaporte até março\nRevisão do carro em dezembro\nPresente de aniversário da Lia\n',
	},
];

// Kept in the trash, to show what it looks like.
export const SAMPLE_TRASHED: ReadonlyArray<SeedFile> = [
	{
		kind: 'text',
		name: 'Rascunho antigo da carta.txt',
		daysAgo: 10,
		text: 'Escrevo para me candidatar à vaga... (rascunho, não usar)\n',
	},
];

// Sent to My files after the rule exists: the rule takes it to Finanças/2026 on its own.
export const RULED_INVOICE: SeedFile = {
	kind: 'pdf',
	name: 'Nota fiscal - celular.pdf',
	title: 'NF-e 002.731.004',
	daysAgo: 2,
	pages: [
		{
			title: 'Nota fiscal eletrônica nº 002.731.004',
			paragraphs: ['- 1 x Celular 256 GB — R$ 3.899,00', 'Valor total: R$ 3.899,00 · Emitida em 29/10/2026'],
		},
	],
};

// Bruno's drive: a little, so it is clear that neither sees the other's.
export const BRUNO_FILES: ReadonlyArray<SeedFile> = [
	{
		kind: 'text',
		name: 'Planejamento de férias.md',
		daysAgo: 40,
		text: '# Férias de janeiro\n\nPraia do Rosa, 10 dias. Reservar pousada até novembro.\n',
	},
	{
		kind: 'text',
		name: 'Lista para a mudança.txt',
		daysAgo: 8,
		text: 'Caixas, fita e plástico bolha.\nAvisar o condomínio da mudança no dia 20.\n',
	},
];
