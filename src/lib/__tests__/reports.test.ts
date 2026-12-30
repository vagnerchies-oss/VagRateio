import { describe, expect, it } from 'vitest';
import type { Adiantamento, Despesa, Evento, Participante } from '../../types';
import {
  agruparItensPorCategoria,
  gerarTextoWhatsAppPendentes,
  montarDetalheDespesasPendentes,
  montarRelatorioAdiantamentos,
  montarRelatorioPendentes,
  montarRelatorioPorPessoa,
} from '../reports';
import { calcularResumoEvento } from '../split';

const evento: Evento = {
  id: 'ev1',
  nome: 'Churrasco',
  data_inicio: '2026-12-29',
  status: 'ativo',
  created_at: '2026-12-29T00:00:00Z',
  updated_at: '2026-12-29T00:00:00Z',
};

const participantes: Participante[] = [
  { id: 'p1', evento_id: 'ev1', nome: 'Ana', created_at: '2026-12-29T00:00:00Z' },
  { id: 'p2', evento_id: 'ev1', nome: 'Beto', created_at: '2026-12-29T00:01:00Z' },
];

const despesas: Despesa[] = [
  {
    id: 'd1',
    evento_id: 'ev1',
    pagador_id: 'p1',
    status: 'paga',
    estabelecimento: 'Açougue',
    data_despesa: '2026-12-29',
    forma_pagamento: 'PIX',
    valor_total: 100,
    origem: 'manual',
    created_at: '2026-12-29T00:00:00Z',
    updated_at: '2026-12-29T00:00:00Z',
    itens: [
      {
        id: 'i1',
        descricao: 'Picanha',
        categoria: 'Carnes e Peixes',
        quantidade: 1,
        unidade: 'KG',
        valor_unitario: 100,
        valor_total: 100,
        participantes_ids: ['p1', 'p2'],
      },
    ],
  },
  {
    id: 'd2',
    evento_id: 'ev1',
    pagador_id: '',
    status: 'pendente',
    estabelecimento: 'Chopp',
    data_despesa: '2026-12-29',
    forma_pagamento: 'PIX',
    valor_total: 80,
    origem: 'manual',
    created_at: '2026-12-29T00:01:00Z',
    updated_at: '2026-12-29T00:01:00Z',
    itens: [
      {
        id: 'i2',
        descricao: 'Barril',
        categoria: 'Bebidas Alcoólicas',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 80,
        valor_total: 80,
        participantes_ids: ['p1', 'p2'],
      },
    ],
  },
  {
    id: 'd3',
    evento_id: 'ev1',
    pagador_id: 'p2',
    status: 'pendente',
    estabelecimento: 'Camisetas',
    data_despesa: '2026-12-29',
    forma_pagamento: 'PIX',
    valor_total: 50,
    origem: 'manual',
    created_at: '2026-12-29T00:02:00Z',
    updated_at: '2026-12-29T00:02:00Z',
    itens: [
      {
        id: 'i3',
        descricao: 'Camiseta Ana',
        categoria: 'Outros',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 50,
        valor_total: 50,
        participantes_ids: ['p1'],
      },
    ],
  },
];

const adiantamentos: Adiantamento[] = [
  {
    id: 'a1',
    evento_id: 'ev1',
    origem_id: 'p2',
    destino_id: 'p1',
    valor: 30,
    data: '2026-12-29',
    forma_pagamento: 'PIX',
    created_at: '2026-12-29T00:00:00Z',
  },
];

describe('reports', () => {
  it('agrupa itens por categoria e respeita filtro de status', () => {
    const todas = agruparItensPorCategoria(despesas, participantes, { status: 'todas' });
    expect(todas.total).toBe(230);
    expect(todas.total_itens).toBe(3);
    expect(todas.grupos[0].categoria).toBe('Carnes e Peixes');

    const pagas = agruparItensPorCategoria(despesas, participantes, { status: 'pagas' });
    expect(pagas.total).toBe(100);
    expect(pagas.grupos).toHaveLength(1);

    const pendentes = agruparItensPorCategoria(despesas, participantes, { status: 'pendentes' });
    expect(pendentes.total).toBe(130);
    expect(pendentes.grupos).toHaveLength(2);
  });

  it('monta relatório de adiantamentos ordenado por motivo/referência com totais por pessoa', () => {
    const adComMotivo: Adiantamento[] = [
      { ...adiantamentos[0], observacoes: 'Adiantamento hospedagem' },
      {
        id: 'a2',
        evento_id: 'ev1',
        origem_id: 'p1',
        destino_id: 'p2',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        despesa_id: 'd3',
        created_at: '2026-12-29T00:01:00Z',
      },
      {
        id: 'a3',
        evento_id: 'ev1',
        origem_id: 'p1',
        destino_id: 'p2',
        valor: 10,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        created_at: '2026-12-29T00:02:00Z',
      },
    ];
    const rel = montarRelatorioAdiantamentos(participantes, adComMotivo, despesas);
    expect(rel.total).toBe(90);
    expect(rel.total_gerais).toBe(40);
    expect(rel.gerais).toHaveLength(2);
    expect(rel.total_parciais).toBe(50);
    expect(rel.parciais_despesas).toHaveLength(1);
    expect(rel.parciais_despesas[0].despesa_nome).toBe('Camisetas');
    // Ordenação: 'Adiantamento hospedagem' → 'Ref.: Camisetas' → sem motivo (no final)
    expect(rel.lista[0].observacoes).toBe('Adiantamento hospedagem');
    expect(rel.lista[0].origem_nome).toBe('Beto');
    expect(rel.lista[0].destino_nome).toBe('Ana');
    expect(rel.lista[1].despesa_nome).toBe('Camisetas');
    expect(rel.lista[1].observacoes).toBe('Ref.: Camisetas');
    expect(rel.lista[2].observacoes).toBeUndefined();
    expect(rel.por_pessoa.find((p) => p.participante.id === 'p1')?.recebido).toBe(30);
    expect(rel.por_pessoa.find((p) => p.participante.id === 'p2')?.enviado).toBe(30);
  });

  it('monta relatório detalhado por pessoa com itens rateados pagos e pendentes', () => {
    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);
    const rel = montarRelatorioPorPessoa(participantes, despesas, adiantamentos, resumo);
    const ana = rel.find((r) => r.resumo.participante.id === 'p1')!;
    const beto = rel.find((r) => r.resumo.participante.id === 'p2')!;

    expect(ana.itens_rateados).toHaveLength(3);
    expect(beto.itens_rateados).toHaveLength(2);
    expect(ana.despesas_pagas).toHaveLength(1);
    expect(beto.despesas_pendentes_resp).toHaveLength(1);
  });

  it('separa despesas pendentes com e sem responsável e gera texto WhatsApp', () => {
    const rel = montarRelatorioPendentes(despesas);
    expect(rel.total).toBe(130);
    expect(rel.com_responsavel).toHaveLength(1);
    expect(rel.sem_responsavel).toHaveLength(1);

    const texto = gerarTextoWhatsAppPendentes(evento, participantes, rel);
    expect(texto).toContain('Chopp');
    expect(texto).toContain('A definir');
    expect(texto).toContain('Camisetas');
    expect(texto).toContain('Resp.: Beto');
  });

  it('monta detalhe de despesas em aberto por pessoa explicitando quem pagou e quem falta', () => {
    const adParcial: Adiantamento[] = [
      {
        id: 'ad-cam',
        evento_id: 'ev1',
        origem_id: 'p1',
        destino_id: 'p2',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        despesa_id: 'd3',
        created_at: '2026-12-29T00:00:00Z',
      },
    ];
    const detalhes = montarDetalheDespesasPendentes(despesas, participantes, adParcial);
    expect(detalhes).toHaveLength(2);

    const camisetas = detalhes.find((d) => d.despesa.id === 'd3')!;
    expect(camisetas.qtd_pagos).toBe(1);
    expect(camisetas.qtd_total).toBe(1);
    expect(camisetas.recebido).toBe(50);
    expect(camisetas.falta).toBe(0);
    expect(camisetas.pessoas[0].quitado).toBe(true);
    expect(camisetas.pessoas[0].destino_nome).toBe('Beto');

    const chopp = detalhes.find((d) => d.despesa.id === 'd2')!;
    expect(chopp.qtd_pagos).toBe(0);
    expect(chopp.qtd_total).toBe(2);
    expect(chopp.falta).toBe(80);
    expect(chopp.pessoas.every((p) => !p.quitado && p.falta === 40)).toBe(true);
  });
});
