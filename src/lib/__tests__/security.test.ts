import { describe, expect, it, beforeEach } from 'vitest';
import type { Despesa, Evento, Participante } from '../../types';
import {
  gerarPacoteEventoJson,
  validarBackupCompletoJson,
  validarPacoteEventoJson,
} from '../exporters';
import { ehDataUrlComprovanteValida } from '../image';
import { dividirValor, multiplicarValor, paraCentavos } from '../money';
import { montarDetalheDespesasPendentes } from '../reports';
import { dividirCentavosPorPeso } from '../split';
import { lerGeminiApiKey, salvarGeminiApiKey } from '../storage';
import { gerarXlsxBytes, sanitizarCelula } from '../xlsx-generator';

const eventoBase: Evento = {
  id: 'ev1',
  nome: 'Churrasco Teste',
  data_inicio: '2026-12-29',
  status: 'ativo',
  created_at: '2026-12-29T00:00:00Z',
  updated_at: '2026-12-29T00:00:00Z',
};

const participantesBase: Participante[] = [
  { id: 'p1', evento_id: 'ev1', nome: 'Ana', created_at: '2026-12-29T00:00:00Z' },
  { id: 'p2', evento_id: 'ev1', nome: 'Beto', created_at: '2026-12-29T00:01:00Z' },
];

const despesaBase: Despesa = {
  id: 'd1',
  evento_id: 'ev1',
  pagador_id: 'p1',
  status: 'paga',
  estabelecimento: 'Mercado',
  data_despesa: '2026-12-29',
  forma_pagamento: 'PIX',
  valor_total: 100,
  origem: 'manual',
  created_at: '2026-12-29T00:00:00Z',
  updated_at: '2026-12-29T00:00:00Z',
  itens: [
    {
      id: 'i1',
      descricao: 'Carne',
      categoria: 'Carnes e Peixes',
      quantidade: 1,
      unidade: 'KG',
      valor_unitario: 100,
      valor_total: 100,
      participantes_ids: ['p1', 'p2'],
    },
  ],
};

describe('segurança — importação JSON e anexos', () => {
  it('aceita apenas DataURLs de imagem ou PDF em base64 válidos', () => {
    expect(ehDataUrlComprovanteValida('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(ehDataUrlComprovanteValida('data:application/pdf;base64,JVBERi0x')).toBe(true);

    expect(ehDataUrlComprovanteValida('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(ehDataUrlComprovanteValida('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(ehDataUrlComprovanteValida('https://evil.example/img.png')).toBe(false);
    expect(ehDataUrlComprovanteValida('javascript:alert(1)')).toBe(false);
  });

  it('rejeita Adiantamento.anexos com data_url inválida, nome inválido ou tipo fora da allowlist', () => {
    const pacote = gerarPacoteEventoJson(eventoBase, participantesBase, [despesaBase], [
      {
        id: 'a1',
        evento_id: 'ev1',
        origem_id: 'p2',
        destino_id: 'p1',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        created_at: '2026-12-29T00:00:00Z',
        anexos: [
          {
            id: 'ax1',
            nome: 'pix.svg',
            tipo: 'comprovante_pix',
            data_url: 'data:image/svg+xml;base64,PHN2Zz4=',
          },
        ],
      },
    ]);

    expect(() => validarPacoteEventoJson(JSON.parse(JSON.stringify(pacote)))).toThrow(/Anexo/);
  });

  it('rejeita datas impossíveis ou timestamps ausentes na importação', () => {
    const semTimestamp = gerarPacoteEventoJson(
      { ...eventoBase, updated_at: '' },
      participantesBase,
      [],
      []
    );
    expect(() => validarPacoteEventoJson(semTimestamp)).toThrow(/updated_at/);

    const dataImpossivel = gerarPacoteEventoJson(
      { ...eventoBase, data_inicio: '2026-02-31' },
      participantesBase,
      [],
      []
    );
    expect(() => validarPacoteEventoJson(dataImpossivel)).toThrow(/calendário/);
  });

  it('rejeita divergência entre valor_total e soma dos itens ou pagador inexistente', () => {
    const adulterada = gerarPacoteEventoJson(
      eventoBase,
      participantesBase,
      [{ ...despesaBase, valor_total: 1 }],
      []
    );
    expect(() => validarPacoteEventoJson(adulterada)).toThrow(/diverge/);

    const pagadorInexistente = gerarPacoteEventoJson(
      eventoBase,
      participantesBase,
      [{ ...despesaBase, pagador_id: 'nao-existe' }],
      []
    );
    expect(() => validarPacoteEventoJson(pagadorInexistente)).toThrow(/pagador/);
  });

  it('rejeita chaves de protótipo em item.pesos', () => {
    const raw = JSON.parse(JSON.stringify(gerarPacoteEventoJson(eventoBase, participantesBase, [despesaBase], [])));
    raw.despesas[0].itens[0].pesos = JSON.parse('{"__proto__": 2, "p1": 1}');
    expect(() => validarPacoteEventoJson(raw)).toThrow(/Pesos/);
  });

  it('rejeita registros órfãos no backup completo e orienta quando tipo de JSON está trocado', () => {
    const backupOrfao = {
      versao: 1,
      tipo: 'rateio-backup-completo',
      exportado_em: '2026-12-29T00:00:00Z',
      eventos: [eventoBase],
      participantes: [
        ...participantesBase,
        { id: 'p3', evento_id: 'ev-inexistente', nome: 'Intruso', created_at: '2026-12-29T00:00:00Z' },
      ],
      despesas: [],
      adiantamentos: [],
    };
    expect(() => validarBackupCompletoJson(backupOrfao)).toThrow(/evento inexistente/);

    const pacote = gerarPacoteEventoJson(eventoBase, participantesBase, [], []);
    expect(() => validarBackupCompletoJson(pacote)).toThrow(/Meus Eventos/);
    expect(() =>
      validarPacoteEventoJson({
        versao: 1,
        tipo: 'rateio-backup-completo',
        exportado_em: '2026-12-29T00:00:00Z',
        eventos: [],
        participantes: [],
        despesas: [],
        adiantamentos: [],
      })
    ).toThrow(/Ajustes/);
  });
});

describe('segurança — planilhas, matemática financeira e chave Gemini', () => {
  it('sanitiza fórmulas com quebra de linha ou espaços e remove chars XML inválidos', () => {
    expect(sanitizarCelula('\n=SUM(1,1)')).toBe("'\n=SUM(1,1)");
    expect(sanitizarCelula('  =CMD()')).toBe("'  =CMD()");

    const bytes = gerarXlsxBytes([
      {
        nome: 'Teste',
        cabecalhos: ['=1+1'],
        linhas: [['Texto\uFFFFlimpo']],
      },
    ]);
    const xmlStr = new TextDecoder().decode(bytes);
    expect(xmlStr).not.toContain('\uFFFF');
  });

  it('mantém soma exata em dividirCentavosPorPeso mesmo com valores e pesos altos e ignora Infinity', () => {
    const mapa = dividirCentavosPorPeso(10_000_000_00, ['p1', 'p2', 'p3'], {
      p1: 999_999,
      p2: 1,
      p3: Number.POSITIVE_INFINITY,
    });
    const soma = (mapa.get('p1') ?? 0) + (mapa.get('p2') ?? 0) + (mapa.get('p3') ?? 0);
    expect(soma).toBe(10_000_000_00);
    expect(mapa.get('p3')).toBeUndefined();
  });

  it('evita overflow silencioso para 0 em multiplicarValor/dividirValor e valores extremos em paraCentavos', () => {
    expect(paraCentavos(1e20)).toBe(0);
    expect(multiplicarValor(1e8, 1e10)).toBe(0);
    expect(dividirValor(100, 1e-300)).toBe(100);
  });

  it('não gera recebido negativo em despesa pendente com item de desconto', () => {
    const pendenteDesconto: Despesa = {
      ...despesaBase,
      id: 'd-pend',
      status: 'pendente',
      pagador_id: '',
      valor_total: 80,
      itens: [
        {
          id: 'i1',
          descricao: 'Consumo',
          categoria: 'Outros',
          quantidade: 1,
          unidade: 'UN',
          valor_unitario: 100,
          valor_total: 100,
          participantes_ids: ['p1'],
        },
        {
          id: 'i2',
          descricao: 'Desconto',
          categoria: 'Desconto / Ajuste',
          quantidade: 1,
          unidade: 'UN',
          valor_unitario: -20,
          valor_total: -20,
          participantes_ids: ['p2'],
        },
      ],
    };

    const detalhes = montarDetalheDespesasPendentes([pendenteDesconto], participantesBase, []);
    expect(detalhes[0].recebido_centavos).toBe(0);
    expect(detalhes[0].falta_centavos).toBe(8000);
  });

  describe('armazenamento de chave Gemini', () => {
    beforeEach(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    it('prioriza sessionStorage sobre localStorage quando salvo apenas na sessão', () => {
      salvarGeminiApiKey('chave-persistente', false);
      expect(lerGeminiApiKey()).toBe('chave-persistente');

      salvarGeminiApiKey('chave-sessao', true);
      expect(lerGeminiApiKey()).toBe('chave-sessao');
      expect(localStorage.getItem('rateio_gemini_api_key')).toBeNull();
    });
  });
});
