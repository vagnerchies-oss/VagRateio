import { describe, expect, it } from 'vitest';
import type { Adiantamento, Despesa, Participante } from '../../types';
import {
  calcularCotasDespesa,
  calcularResumoEvento,
  dividirCentavosExato,
  dividirCentavosPorPeso,
} from '../split';

function p(id: string, nome: string): Participante {
  return { id, evento_id: 'ev1', nome, created_at: '2026-12-29T00:00:00Z' };
}

function saldoDe(resumo: ReturnType<typeof calcularResumoEvento>, id: string): number {
  return resumo.por_participante.find((r) => r.participante.id === id)?.saldo ?? 0;
}

describe('dividirCentavosExato', () => {
  it('distribui centavo restante de forma determinística e exata (R$ 100 ÷ 3)', () => {
    const mapa = dividirCentavosExato(10000, ['c', 'a', 'b']);
    expect(mapa.get('a')).toBe(3334);
    expect(mapa.get('b')).toBe(3333);
    expect(mapa.get('c')).toBe(3333);
    const soma = Array.from(mapa.values()).reduce((acc, v) => acc + v, 0);
    expect(soma).toBe(10000);
  });

  it('funciona corretamente com descontos negativos (-R$ 10 ÷ 3)', () => {
    const mapa = dividirCentavosExato(-1000, ['a', 'b', 'c']);
    const soma = Array.from(mapa.values()).reduce((acc, v) => acc + v, 0);
    expect(soma).toBe(-1000);
  });
});

describe('calcularResumoEvento', () => {
  it('Cenário 1 — Jantar com 5 pessoas e adiantamento de R$ 20 para Márcio', () => {
    const participantes = [
      p('marcio', 'Márcio'),
      p('joao', 'João'),
      p('jose', 'José'),
      p('ana', 'Ana'),
      p('maria', 'Maria'),
    ];
    const todos = participantes.map((x) => x.id);

    const despesas: Despesa[] = [
      {
        id: 'd1',
        evento_id: 'ev1',
        pagador_id: 'marcio',
        estabelecimento: 'Açougue',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 150,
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
            valor_unitario: 150,
            valor_total: 150,
            participantes_ids: todos,
          },
        ],
      },
      {
        id: 'd2',
        evento_id: 'ev1',
        pagador_id: 'joao',
        estabelecimento: 'Bebidas',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 80,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i2',
            descricao: 'Bebida',
            categoria: 'Bebidas',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 80,
            valor_total: 80,
            participantes_ids: todos,
          },
        ],
      },
      {
        id: 'd3',
        evento_id: 'ev1',
        pagador_id: 'maria',
        estabelecimento: 'Confeitaria',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 50,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i3',
            descricao: 'Sobremesa',
            categoria: 'Sobremesas e Doces',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 50,
            valor_total: 50,
            participantes_ids: todos,
          },
        ],
      },
      {
        id: 'd4',
        evento_id: 'ev1',
        pagador_id: 'jose',
        estabelecimento: 'Aluguel e Limpeza',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 120,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i4',
            descricao: 'Aluguel + Limpeza',
            categoria: 'Aluguel / Local',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 120,
            valor_total: 120,
            participantes_ids: todos,
          },
        ],
      },
    ];

    const adiantamentos: Adiantamento[] = ['joao', 'jose', 'ana', 'maria'].map((id, idx) => ({
      id: `a${idx}`,
      evento_id: 'ev1',
      origem_id: id,
      destino_id: 'marcio',
      valor: 20,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      created_at: '2026-12-29T00:00:00Z',
    }));

    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);
    expect(resumo.total).toBe(400);
    expect(resumo.total_adiantamentos).toBe(80);
    expect(resumo.invariante_ok).toBe(true);
    expect(saldoDe(resumo, 'marcio')).toBe(-10);
    expect(saldoDe(resumo, 'joao')).toBe(20);
    expect(saldoDe(resumo, 'jose')).toBe(60);
    expect(saldoDe(resumo, 'ana')).toBe(-60);
    expect(saldoDe(resumo, 'maria')).toBe(-10);

    const totalAcerto = resumo.acerto_minimo.reduce((acc, t) => acc + t.valor_centavos, 0);
    expect(totalAcerto).toBe(8000);
  });

  it('Cenário 2 — Viagem com 5 pessoas e Fulano3 como caixa (R$ 200 dos outros 4)', () => {
    const participantes = [
      p('f1', 'Fulano1'),
      p('f2', 'Fulano2'),
      p('f3', 'Fulano3'),
      p('f4', 'Fulano4'),
      p('f5', 'Fulano5'),
    ];
    const todos = participantes.map((x) => x.id);

    const despesas: Despesa[] = [
      {
        id: 'd1',
        evento_id: 'ev1',
        pagador_id: 'f1',
        estabelecimento: 'Hotel',
        data_despesa: '2026-12-29',
        forma_pagamento: 'Cartão de Crédito',
        valor_total: 500,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i1',
            descricao: 'Reserva Hotel',
            categoria: 'Hospedagem',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 500,
            valor_total: 500,
            participantes_ids: todos,
          },
        ],
      },
      {
        id: 'd2',
        evento_id: 'ev1',
        pagador_id: 'f2',
        estabelecimento: 'Posto',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 300,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i2',
            descricao: 'Gasolina',
            categoria: 'Combustível',
            quantidade: 1,
            unidade: 'LT',
            valor_unitario: 300,
            valor_total: 300,
            participantes_ids: todos,
          },
        ],
      },
      {
        id: 'd3',
        evento_id: 'ev1',
        pagador_id: 'f3',
        estabelecimento: 'Mercado',
        data_despesa: '2026-12-29',
        forma_pagamento: 'Dinheiro',
        valor_total: 700,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i3',
            descricao: 'Alimentação',
            categoria: 'Alimentação',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 700,
            valor_total: 700,
            participantes_ids: todos,
          },
        ],
      },
    ];

    const adiantamentos: Adiantamento[] = ['f1', 'f2', 'f4', 'f5'].map((id, idx) => ({
      id: `a${idx}`,
      evento_id: 'ev1',
      origem_id: id,
      destino_id: 'f3',
      valor: 200,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      created_at: '2026-12-29T00:00:00Z',
    }));

    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);
    expect(resumo.total).toBe(1500);
    expect(resumo.invariante_ok).toBe(true);
    expect(saldoDe(resumo, 'f1')).toBe(400);
    expect(saldoDe(resumo, 'f2')).toBe(200);
    expect(saldoDe(resumo, 'f3')).toBe(-400);
    expect(saldoDe(resumo, 'f4')).toBe(-100);
    expect(saldoDe(resumo, 'f5')).toBe(-100);
  });

  it('Rateio desigual por item exclui quem não bebe', () => {
    const participantes = [p('a', 'Ana'), p('b', 'Beto'), p('c', 'Carlos')];
    const despesas: Despesa[] = [
      {
        id: 'd1',
        evento_id: 'ev1',
        pagador_id: 'b',
        estabelecimento: 'Mercado',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 150,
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
            valor_unitario: 90,
            valor_total: 90,
            participantes_ids: ['a', 'b', 'c'],
          },
          {
            id: 'i2',
            descricao: 'Cerveja',
            categoria: 'Bebidas Alcoólicas',
            quantidade: 1,
            unidade: 'CX',
            valor_unitario: 60,
            valor_total: 60,
            participantes_ids: ['b', 'c'], // Ana não bebe
          },
        ],
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    expect(resumo.por_participante.find((r) => r.participante.id === 'a')?.cota).toBe(30);
    expect(resumo.por_participante.find((r) => r.participante.id === 'b')?.cota).toBe(60);
    expect(resumo.por_participante.find((r) => r.participante.id === 'c')?.cota).toBe(60);
    expect(saldoDe(resumo, 'a')).toBe(-30);
    expect(saldoDe(resumo, 'b')).toBe(90);
    expect(saldoDe(resumo, 'c')).toBe(-60);
  });

  it('Adiantamento do próprio destinatário para si mesmo soma no total e mantém saldo neutro', () => {
    const participantes = [p('a', 'Ana'), p('b', 'Beto')];
    const despesas: Despesa[] = [
      {
        id: 'd1',
        evento_id: 'ev1',
        pagador_id: 'a',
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
            descricao: 'Compras',
            categoria: 'Alimentação',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 100,
            valor_total: 100,
            participantes_ids: ['a', 'b'],
          },
        ],
      },
    ];

    const adiantamentos: Adiantamento[] = [
      {
        id: 'ad-self',
        evento_id: 'ev1',
        origem_id: 'a',
        destino_id: 'a',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        created_at: '2026-12-29T00:00:00Z',
      },
      {
        id: 'ad-b',
        evento_id: 'ev1',
        origem_id: 'b',
        destino_id: 'a',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        created_at: '2026-12-29T00:00:00Z',
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);
    expect(resumo.invariante_ok).toBe(true);
    expect(resumo.total_adiantamentos).toBe(100);
    const resumoA = resumo.por_participante.find((r) => r.participante.id === 'a');
    expect(resumoA?.adiantamentos_enviados).toBe(50);
    expect(resumoA?.adiantamentos_recebidos).toBe(100);
    expect(saldoDe(resumo, 'a')).toBe(0);
    expect(saldoDe(resumo, 'b')).toBe(0);
  });

  it('Despesas pendentes (com ou sem pagador) ficam fora do acerto e somam no previsto', () => {
    const participantes = [
      p('p1', 'Ana'),
      p('p2', 'Beto'),
      p('p3', 'Carlos'),
      p('p4', 'Dani'),
      p('p5', 'Eva'),
      p('p6', 'Fábio'),
      p('p7', 'Gabi'),
    ];

    const despesas: Despesa[] = [
      {
        id: 'd-paga',
        evento_id: 'ev1',
        pagador_id: 'p1',
        status: 'paga',
        estabelecimento: 'Gelo',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 70,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i0',
            descricao: 'Gelo',
            categoria: 'Outros',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 70,
            valor_total: 70,
            participantes_ids: participantes.map((x) => x.id),
          },
        ],
      },
      {
        id: 'd-camisetas',
        evento_id: 'ev1',
        pagador_id: 'p2', // responsável definido, mas ainda não paga
        status: 'pendente',
        estabelecimento: 'Camisetas',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 250,
        origem: 'manual',
        created_at: '2026-12-29T00:01:00Z',
        updated_at: '2026-12-29T00:01:00Z',
        itens: [
          {
            id: 'i1',
            descricao: '5 Camisetas',
            categoria: 'Outros',
            quantidade: 5,
            unidade: 'UN',
            valor_unitario: 50,
            valor_total: 250,
            participantes_ids: ['p1', 'p2', 'p3', 'p4', 'p5'], // p6 e p7 não encomendaram
          },
        ],
      },
      {
        id: 'd-chopp',
        evento_id: 'ev1',
        pagador_id: '', // sem pagador definido
        status: 'pendente',
        estabelecimento: 'Chopp',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 140,
        origem: 'manual',
        created_at: '2026-12-29T00:02:00Z',
        updated_at: '2026-12-29T00:02:00Z',
        itens: [
          {
            id: 'i2',
            descricao: 'Barril de chopp',
            categoria: 'Bebidas Alcoólicas',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 140,
            valor_total: 140,
            participantes_ids: participantes.map((x) => x.id),
          },
        ],
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    expect(resumo.total).toBe(70);
    expect(resumo.total_pendente).toBe(390);
    expect(resumo.total_previsto).toBe(460);

    // Saldo considera apenas despesa paga (Gelo = 70 / 7 = 10 cada)
    expect(saldoDe(resumo, 'p1')).toBe(60);
    expect(saldoDe(resumo, 'p2')).toBe(-10);
    expect(saldoDe(resumo, 'p6')).toBe(-10);

    // Cota pendente: p1..p5 = 50 (camiseta) + 20 (chopp) = 70; p6 e p7 = 20 (só chopp)
    expect(resumo.por_participante.find((r) => r.participante.id === 'p1')?.cota_pendente).toBe(70);
    expect(resumo.por_participante.find((r) => r.participante.id === 'p2')?.cota_pendente).toBe(70);
    expect(resumo.por_participante.find((r) => r.participante.id === 'p6')?.cota_pendente).toBe(20);
    expect(resumo.por_participante.find((r) => r.participante.id === 'p7')?.cota_pendente).toBe(20);
  });

  it('Cota pendente (previsto) abate adiantamento já vinculado à despesa pendente', () => {
    const participantes = [p('joao', 'João'), p('beto', 'Beto')];
    const despesaCamiseta: Despesa = {
      id: 'd-cam',
      evento_id: 'ev1',
      pagador_id: 'beto',
      status: 'pendente',
      estabelecimento: 'Camisetas',
      data_despesa: '2026-12-29',
      forma_pagamento: 'PIX',
      valor_total: 100,
      origem: 'manual',
      created_at: '2026-12-29T00:00:00Z',
      updated_at: '2026-12-29T00:00:00Z',
      itens: [
        {
          id: 'i1',
          descricao: 'Camisetas',
          categoria: 'Outros',
          quantidade: 2,
          unidade: 'UN',
          valor_unitario: 50,
          valor_total: 100,
          participantes_ids: ['joao', 'beto'],
        },
      ],
    };

    const adiantamentos: Adiantamento[] = [
      {
        id: 'ad-joao',
        evento_id: 'ev1',
        origem_id: 'joao',
        destino_id: 'beto',
        valor: 50,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        despesa_id: 'd-cam',
        observacoes: 'Ref.: Camisetas',
        created_at: '2026-12-29T00:01:00Z',
      },
    ];

    // Enquanto pendente: João já pagou sua camiseta → previsto = 0; Beto ainda tem 50 previsto
    const resumoPendente = calcularResumoEvento(participantes, [despesaCamiseta], adiantamentos);
    expect(resumoPendente.invariante_ok).toBe(true);
    expect(resumoPendente.por_participante.find((r) => r.participante.id === 'joao')?.cota_pendente).toBe(0);
    expect(resumoPendente.por_participante.find((r) => r.participante.id === 'beto')?.cota_pendente).toBe(50);
    // Saldo real continua refletindo o dinheiro que está com Beto
    expect(saldoDe(resumoPendente, 'joao')).toBe(50);
    expect(saldoDe(resumoPendente, 'beto')).toBe(-50);

    // Quando Beto paga a encomenda: João fica quitado (0) e Beto fica +50 (a receber do próprio bolso)
    const resumoPago = calcularResumoEvento(
      participantes,
      [{ ...despesaCamiseta, status: 'paga' }],
      adiantamentos
    );
    expect(resumoPago.invariante_ok).toBe(true);
    expect(saldoDe(resumoPago, 'joao')).toBe(0);
    expect(saldoDe(resumoPago, 'beto')).toBe(0);
  });
});

describe('dividirCentavosPorPeso', () => {
  it('divide proporcionalmente por cotas/refeições com soma exata (zero diferença de arredondamento)', () => {
    // Exemplo inspirado no ENART: 3 pessoas com 6, 4 e 1 refeições = 11 cotas, R$ 100,00
    const mapa = dividirCentavosPorPeso(10000, ['alex', 'angelina', 'chapo'], {
      alex: 6,
      angelina: 4,
      chapo: 1,
    });
    const soma = Array.from(mapa.values()).reduce((acc, v) => acc + v, 0);
    expect(soma).toBe(10000);
    expect(mapa.get('alex')).toBeGreaterThan(mapa.get('angelina')!);
    expect(mapa.get('angelina')).toBeGreaterThan(mapa.get('chapo')!);
  });

  it('funciona no calcularResumoEvento garantindo invariante_ok === true', () => {
    const participantes = [p('alex', 'Alex'), p('angelina', 'Angelina'), p('chapo', 'Chapo')];
    const despesas: Despesa[] = [
      {
        id: 'd-ref',
        evento_id: 'ev1',
        pagador_id: 'alex',
        status: 'paga',
        estabelecimento: 'Alimentação CTG',
        data_despesa: '2026-12-29',
        forma_pagamento: 'PIX',
        valor_total: 264.55,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-29T00:00:00Z',
        itens: [
          {
            id: 'i-ref',
            descricao: 'Refeições',
            categoria: 'Alimentação',
            quantidade: 11,
            unidade: 'UN',
            valor_unitario: 24.05,
            valor_total: 264.55,
            participantes_ids: ['alex', 'angelina', 'chapo'],
            pesos: { alex: 6, angelina: 4, chapo: 1 },
          },
        ],
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    const somaCotas = resumo.por_participante.reduce((acc, r) => acc + r.cota_centavos, 0);
    expect(somaCotas).toBe(26455);
  });

  it('Adiantamento previsto (combinado) não altera o saldo nem o previsto de despesa até ser confirmado', () => {
    const participantes = [p('ricardo', 'Ricardo'), p('marcio', 'Marcio'), p('tiago', 'Tiago')];
    const adiantamentos: Adiantamento[] = [
      {
        id: 'ad-prev',
        evento_id: 'ev1',
        origem_id: 'ricardo',
        destino_id: 'marcio',
        valor: 600,
        data: '2026-12-29',
        forma_pagamento: 'PIX',
        status: 'previsto',
        observacoes: 'Adiantamento combinado',
        created_at: '2026-12-29T00:00:00Z',
      },
    ];

    const resumoPrev = calcularResumoEvento(participantes, [], adiantamentos);
    expect(resumoPrev.invariante_ok).toBe(true);
    expect(resumoPrev.total_adiantamentos).toBe(0);
    expect(resumoPrev.total_adiantamentos_previstos).toBe(600);
    expect(saldoDe(resumoPrev, 'ricardo')).toBe(0);
    expect(saldoDe(resumoPrev, 'marcio')).toBe(0);
    expect(saldoDe(resumoPrev, 'tiago')).toBe(0);

    // Após confirmar recebimento
    const resumoConf = calcularResumoEvento(participantes, [], [
      { ...adiantamentos[0], status: 'confirmado' },
    ]);
    expect(resumoConf.invariante_ok).toBe(true);
    expect(resumoConf.total_adiantamentos).toBe(600);
    expect(resumoConf.total_adiantamentos_previstos).toBe(0);
    expect(saldoDe(resumoConf, 'ricardo')).toBe(600);
    expect(saldoDe(resumoConf, 'marcio')).toBe(-600);
  });

  it('Cota fixa (Opção A): Tiago paga R$ 500 fixos abatidos dos demais + extras individuais', () => {
    const participantes: Participante[] = [
      p('marcio', 'Marcio'),
      p('vagner', 'Vagner'),
      p('alemao', 'Alemão'),
      p('ricardo', 'Ricardo'),
      p('alexandre', 'Alexandre'),
      p('ronirio', 'Ronirio'),
      { ...p('tiago', 'Tiago'), cota_fixa: 500 },
    ];
    const seisIds = ['marcio', 'vagner', 'alemao', 'ricardo', 'alexandre', 'ronirio'];

    const despesas: Despesa[] = [
      {
        id: 'd-mercado',
        evento_id: 'ev1',
        pagador_id: 'marcio',
        status: 'paga',
        estabelecimento: 'Supermercado',
        data_despesa: '2026-12-30',
        forma_pagamento: 'PIX',
        valor_total: 1100, // 1100 - 500 (Tiago) = 600 / 6 = 100 cada!
        origem: 'manual',
        created_at: '2026-12-30T00:00:00Z',
        updated_at: '2026-12-30T00:00:00Z',
        itens: [
          {
            id: 'i-merc',
            descricao: 'Compras gerais',
            categoria: 'Alimentação',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 1100,
            valor_total: 1100,
            participantes_ids: seisIds,
          },
        ],
      },
      {
        id: 'd-extra-tiago',
        evento_id: 'ev1',
        pagador_id: 'marcio',
        status: 'paga',
        estabelecimento: 'Camiseta Tiago',
        data_despesa: '2026-12-30',
        forma_pagamento: 'PIX',
        valor_total: 95,
        origem: 'manual',
        created_at: '2026-12-30T00:01:00Z',
        updated_at: '2026-12-30T00:01:00Z',
        itens: [
          {
            id: 'i-cam-t',
            descricao: 'Camiseta extra',
            categoria: 'Outros',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 95,
            valor_total: 95,
            participantes_ids: ['tiago'],
          },
        ],
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    const tiago = resumo.por_participante.find((r) => r.participante.id === 'tiago')!;
    const vagner = resumo.por_participante.find((r) => r.participante.id === 'vagner')!;
    // Tiago: 500 (fixa) + 95 (extra camiseta) = 595
    expect(tiago.cota_fixa).toBe(500);
    expect(tiago.cota).toBe(595);
    expect(tiago.saldo).toBe(-595);
    // Outros 6: (1100 - 500) / 6 = 100 cada (com abatimento exato de -83.33/-83.34)
    expect(vagner.abatimento_cota_fixa_centavos).toBeLessThan(0);
    const somaCotas = resumo.por_participante.reduce((acc, r) => acc + r.cota_centavos, 0);
    expect(somaCotas).toBe(119500);
  });

  it('Agrupa itens com o mesmo rateio igualitário para evitar acúmulo de centavos de resto', () => {
    const participantes = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((id) =>
      p(id, id.toUpperCase())
    );
    const todosIds = participantes.map((x) => x.id);
    // 45 itens cujo resto por 7 acumularia dezenas de centavos nas mesmas pessoas
    const itens = Array.from({ length: 45 }, (_, idx) => ({
      id: `item-${idx}`,
      descricao: `Produto ${idx + 1}`,
      categoria: 'Alimentação',
      quantidade: 1,
      unidade: 'UN',
      valor_unitario: 10.03,
      valor_total: 10.03,
      participantes_ids: todosIds,
    }));
    const despesas: Despesa[] = [
      {
        id: 'd-mercado',
        evento_id: 'ev1',
        pagador_id: 'p1',
        status: 'paga',
        estabelecimento: 'Supermercado',
        data_despesa: '2026-12-30',
        forma_pagamento: 'PIX',
        valor_total: 451.35,
        origem: 'cupom_ia',
        created_at: '2026-12-30T00:00:00Z',
        updated_at: '2026-12-30T00:00:00Z',
        itens,
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    const cotas = resumo.por_participante.map((r) => r.cota_centavos);
    const min = Math.min(...cotas);
    const max = Math.max(...cotas);
    expect(max - min).toBeLessThanOrEqual(1);
    expect(cotas.reduce((a, b) => a + b, 0)).toBe(45135);

    // O mesmo vale para calcularCotasDespesa (usado em despesas pendentes)
    const cotasDespesa = Array.from(calcularCotasDespesa(despesas[0], participantes).values());
    expect(Math.max(...cotasDespesa) - Math.min(...cotasDespesa)).toBeLessThanOrEqual(1);
    expect(cotasDespesa.reduce((a, b) => a + b, 0)).toBe(45135);
  });

  it('Pagamento parcial ao fornecedor (Camisetas R$ 690, sinal R$ 400 pelo caixa) abate cota e pagador mantendo invariante exato', () => {
    const participantes = ['marcio', 'vagner', 'alemao', 'ricardo', 'alexandre', 'tiago'].map(
      (id) => p(id, id)
    );
    const despesas: Despesa[] = [
      {
        id: 'd-cam',
        evento_id: 'ev1',
        pagador_id: 'marcio',
        status: 'pendente',
        estabelecimento: 'Camisetas',
        data_despesa: '2027-01-06',
        forma_pagamento: 'PIX',
        valor_total: 690,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-31T00:00:00Z',
        pagamentos_parciais: [
          {
            id: 'pp-1',
            pagador_id: 'marcio',
            valor: 400,
            data: '2026-12-31',
            forma_pagamento: 'PIX',
            observacoes: 'Pagamento parcial ao fornecedor',
            created_at: '2026-12-31T00:00:00Z',
          },
        ],
        itens: [
          {
            id: 'i-cam',
            descricao: 'Camisetas',
            categoria: 'Outros',
            quantidade: 6,
            unidade: 'UN',
            valor_unitario: 115,
            valor_total: 690,
            participantes_ids: participantes.map((x) => x.id),
          },
        ],
      },
    ];
    // Alemão e Alexandre já pagaram R$ 115 cada para o Marcio
    const adiantamentos: Adiantamento[] = [
      {
        id: 'ad-1',
        evento_id: 'ev1',
        origem_id: 'alemao',
        destino_id: 'marcio',
        valor: 115,
        data: '2026-12-31',
        forma_pagamento: 'PIX',
        despesa_id: 'd-cam',
        created_at: '2026-12-31T00:00:00Z',
      },
      {
        id: 'ad-2',
        evento_id: 'ev1',
        origem_id: 'alexandre',
        destino_id: 'marcio',
        valor: 115,
        data: '2026-12-31',
        forma_pagamento: 'PIX',
        despesa_id: 'd-cam',
        created_at: '2026-12-31T00:00:00Z',
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);
    expect(resumo.invariante_ok).toBe(true);
    expect(resumo.total).toBe(400);
    expect(resumo.total_pendente).toBe(290);
    expect(resumo.total_previsto).toBe(690);

    const marcio = resumo.por_participante.find((r) => r.participante.id === 'marcio')!;
    const vagner = resumo.por_participante.find((r) => r.participante.id === 'vagner')!;
    const alemao = resumo.por_participante.find((r) => r.participante.id === 'alemao')!;

    expect(marcio.despesas_pagas).toBe(400);
    expect(vagner.cota_centavos + vagner.cota_pendente_centavos).toBe(11500);
    expect(alemao.cota_pendente).toBe(0); // já coberto pelo PIX de R$ 115
  });

  it('Pagamento individual direto ao fornecedor quita a cota da pessoa sem creditar o responsável', () => {
    const participantes = ['marcio', 'vagner', 'alemao', 'ricardo', 'alexandre', 'tiago'].map(
      (id) => p(id, id)
    );
    const despesas: Despesa[] = [
      {
        id: 'd-cam',
        evento_id: 'ev1',
        pagador_id: 'marcio',
        status: 'pendente',
        estabelecimento: 'Camisetas',
        data_despesa: '2027-01-06',
        forma_pagamento: 'PIX',
        valor_total: 690,
        origem: 'manual',
        created_at: '2026-12-29T00:00:00Z',
        updated_at: '2026-12-31T00:00:00Z',
        pagamentos_parciais: [
          {
            id: 'pp-marcio',
            pagador_id: 'marcio',
            valor: 400,
            data: '2026-12-31',
            forma_pagamento: 'PIX',
            created_at: '2026-12-31T00:00:00Z',
          },
          {
            id: 'pp-vagner',
            pagador_id: 'vagner',
            quitando_participante_id: 'vagner',
            valor: 115,
            data: '2026-12-31',
            forma_pagamento: 'PIX',
            created_at: '2026-12-31T00:01:00Z',
          },
        ],
        itens: [
          {
            id: 'i-cam',
            descricao: 'Camisetas',
            categoria: 'Outros',
            quantidade: 6,
            unidade: 'UN',
            valor_unitario: 115,
            valor_total: 690,
            participantes_ids: participantes.map((x) => x.id),
          },
        ],
      },
    ];

    const resumo = calcularResumoEvento(participantes, despesas, []);
    expect(resumo.invariante_ok).toBe(true);
    expect(resumo.total).toBe(515); // 400 + 115
    expect(resumo.total_pendente).toBe(175); // 5 x 35
    expect(resumo.total_previsto).toBe(690);

    const marcio = resumo.por_participante.find((r) => r.participante.id === 'marcio')!;
    const vagner = resumo.por_participante.find((r) => r.participante.id === 'vagner')!;
    const ricardo = resumo.por_participante.find((r) => r.participante.id === 'ricardo')!;

    // Vagner pagou sua própria camiseta direto ao fornecedor: saldo zero, não gera crédito para o Marcio
    expect(vagner.despesas_pagas).toBe(115);
    expect(vagner.cota).toBe(115);
    expect(vagner.cota_pendente).toBe(0);
    expect(vagner.saldo).toBe(0);
    expect(marcio.adiantamentos_recebidos).toBe(0);
    expect(marcio.despesas_pagas).toBe(400);
    // Os outros 5 dividem os 400 pagos pelo Marcio (80 cada) e ainda falta 35 cada
    expect(ricardo.cota).toBe(80);
    expect(ricardo.cota_pendente).toBe(35);
  });
});
