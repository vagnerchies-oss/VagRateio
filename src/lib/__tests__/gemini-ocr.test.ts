import { describe, expect, it } from 'vitest';
import { parseRespostaCupomGemini } from '../gemini-ocr';

describe('parseRespostaCupomGemini', () => {
  it('categoriza itens automaticamente e calcula diferença com o total lido', () => {
    const res = parseRespostaCupomGemini(
      {
        e: 'Supermercado Central',
        d: '2026-12-29',
        p: 'PIX',
        t: 110.0,
        i: [
          { n: 'Picanha bovina', q: 1, u: 'KG', vu: 80, vt: 80 },
          { n: 'Cerveja Heineken', q: 2, u: 'UN', vu: 20, vt: 40 },
        ],
      },
      'gemini-2.5-flash'
    );

    expect(res.estabelecimento).toBe('Supermercado Central');
    expect(res.data_despesa).toBe('2026-12-29');
    expect(res.forma_pagamento).toBe('PIX');
    expect(res.itens[0].categoria).toBe('Carnes e Peixes');
    expect(res.itens[1].categoria).toBe('Bebidas Alcoólicas');
    expect(res.soma_itens).toBe(120);
    expect(res.total_lido_nota).toBe(110);
    expect(res.diferenca_centavos).toBe(1000);
  });

  it('rejeita data inválida de calendário sem falhar o cupom inteiro', () => {
    const res = parseRespostaCupomGemini(
      {
        e: 'Padaria',
        d: '2026-02-31',
        i: [{ n: 'Pão francês', q: 1, u: 'KG', vu: 15, vt: 15 }],
      },
      'gemini-2.5-flash'
    );
    expect(res.data_despesa).toBeUndefined();
    expect(res.itens).toHaveLength(1);
  });
});
