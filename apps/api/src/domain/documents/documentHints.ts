// Words a bill, a receipt or an invoice carries in its text, in Portuguese and English: a file whose
// text has none of them is not worth asking the model about when reading many at once.
export const DOCUMENT_HINT_WORDS: ReadonlyArray<string> = [
	'total',
	'valor',
	'vencimento',
	'nota fiscal',
	'recibo',
	'fatura',
	'boleto',
	'cnpj',
	'pagamento',
	'invoice',
	'receipt',
	'amount due',
	'payment',
];
