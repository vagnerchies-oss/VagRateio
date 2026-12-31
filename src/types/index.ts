export type FormaPagamento =
  | 'Não informado'
  | 'PIX'
  | 'Dinheiro'
  | 'Cartão de Crédito'
  | 'Cartão de Débito'
  | 'Vale Refeição / Alimentação'
  | 'Boleto'
  | 'Outro';

export const FORMAS_PAGAMENTO: readonly FormaPagamento[] = [
  'Não informado',
  'PIX',
  'Dinheiro',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Vale Refeição / Alimentação',
  'Boleto',
  'Outro',
];

export type UnidadeItem = 'UN' | 'KG' | 'LT' | 'PCT' | 'CX';

export const UNIDADES_ITEM: readonly UnidadeItem[] = ['UN', 'KG', 'LT', 'PCT', 'CX'];

export type StatusEvento = 'ativo' | 'encerrado';

export type StatusDespesa = 'paga' | 'pendente';

export type StatusAdiantamento = 'confirmado' | 'previsto';

export type TipoAnexo = 'cupom' | 'comprovante_pix' | 'outro';

export interface AnexoArquivo {
  id: string;
  data_url: string;
  nome: string;
  tipo: TipoAnexo;
}

export interface Evento {
  id: string;
  nome: string;
  data_inicio: string; // YYYY-MM-DD
  data_fim?: string; // YYYY-MM-DD (opcional, para viagens)
  observacoes?: string;
  status: StatusEvento;
  created_at: string;
  updated_at: string;
}

export interface Participante {
  id: string;
  evento_id: string;
  nome: string;
  chave_pix?: string;
  cota_fixa?: number; // opcional: contribuição fixa no rateio geral (abatida dos demais)
  created_at: string;
}

export interface ItemDespesa {
  id: string;
  descricao: string;
  categoria: string;
  quantidade: number;
  unidade: UnidadeItem | string;
  valor_unitario: number;
  valor_total: number; // pode ser negativo apenas para ajuste/desconto global
  participantes_ids: string[];
  pesos?: Record<string, number>; // opcional: cotas/pesos por participante (ex.: refeições, diárias)
}

export interface PagamentoParcialDespesa {
  id: string;
  pagador_id: string; // quem efetuou este pagamento parcial ao fornecedor (ex.: responsável pelo caixa)
  valor: number; // > 0
  data: string; // YYYY-MM-DD
  forma_pagamento: FormaPagamento;
  observacoes?: string;
  anexos?: AnexoArquivo[];
  quitando_participante_id?: string; // quando o participante pagou a própria cota diretamente ao fornecedor
  created_at: string;
}

export interface Despesa {
  id: string;
  evento_id: string;
  pagador_id: string; // vazio ('') quando status === 'pendente' e pagador ainda não definido
  status?: StatusDespesa; // padrão: 'paga' (retrocompatibilidade)
  estabelecimento: string;
  data_despesa: string; // YYYY-MM-DD
  forma_pagamento: FormaPagamento;
  valor_total: number; // sempre reconciliado com a soma dos itens
  origem: 'manual' | 'cupom_ia';
  observacoes?: string;
  foto_comprovante?: string; // legado: DataURL único (retrocompatibilidade)
  comprovante_nome?: string; // legado: nome do arquivo único
  anexos?: AnexoArquivo[]; // múltiplos anexos: cupons (várias fotos), comprovante PIX, PDFs
  pagamentos_parciais?: PagamentoParcialDespesa[]; // pagamentos parciais/sinais feitos ao fornecedor
  itens: ItemDespesa[];
  created_at: string;
  updated_at: string;
}

export interface Adiantamento {
  id: string;
  evento_id: string;
  origem_id: string;
  destino_id: string;
  valor: number; // > 0
  data: string; // YYYY-MM-DD
  forma_pagamento: FormaPagamento;
  status?: StatusAdiantamento; // padrão: 'confirmado' (retrocompatibilidade)
  observacoes?: string;
  despesa_id?: string; // vínculo opcional quando o adiantamento quita a cota de uma despesa pendente
  comprovante?: string; // legado: DataURL único (retrocompatibilidade)
  comprovante_nome?: string; // legado: nome do arquivo único
  anexos?: AnexoArquivo[]; // múltiplos anexos (imagens e PDFs de comprovante PIX)
  created_at: string;
}

export interface ResumoParticipante {
  participante: Participante;
  cota_centavos: number;
  cota: number;
  cota_fixa_centavos: number;
  cota_fixa: number;
  abatimento_cota_fixa_centavos: number;
  abatimento_cota_fixa: number;
  cota_pendente_centavos: number;
  cota_pendente: number;
  despesas_pagas_centavos: number;
  despesas_pagas: number;
  adiantamentos_enviados_centavos: number;
  adiantamentos_enviados: number;
  adiantamentos_previstos_centavos: number;
  adiantamentos_previstos: number;
  adiantamentos_recebidos_centavos: number;
  adiantamentos_recebidos: number;
  saldo_centavos: number; // positivo = receber, negativo = pagar
  saldo: number;
}

export interface TransferenciaAcerto {
  de: Participante;
  para: Participante;
  valor_centavos: number;
  valor: number;
}

export interface ResumoCategoriaEvento {
  categoria: string;
  valor_centavos: number;
  valor: number;
  quantidade_itens: number;
  porcentagem: number;
  cor: string;
}

export interface ResumoEvento {
  total_centavos: number;
  total: number;
  total_pendente_centavos: number;
  total_pendente: number;
  total_previsto_centavos: number;
  total_previsto: number;
  media_por_pessoa: number;
  total_itens: number;
  total_adiantamentos_centavos: number;
  total_adiantamentos: number;
  total_adiantamentos_previstos_centavos: number;
  total_adiantamentos_previstos: number;
  por_participante: ResumoParticipante[];
  por_categoria: ResumoCategoriaEvento[];
  acerto_minimo: TransferenciaAcerto[];
  invariante_ok: boolean;
}

export interface PacoteEventoJson {
  versao: 1;
  tipo: 'rateio-evento';
  exportado_em: string;
  evento: Evento;
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
}

export interface PacoteBackupCompletoJson {
  versao: 1;
  tipo: 'rateio-backup-completo';
  exportado_em: string;
  eventos: Evento[];
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
}
