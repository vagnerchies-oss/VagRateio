import { describe, expect, it } from 'vitest';
import type { Evento, Participante } from '../../types';
import {
  gerarPacoteEventoJson,
  gerarTextoWhatsApp,
  validarPacoteEventoJson,
} from '../exporters';
import { calcularResumoEvento } from '../split';

describe('exporters', () => {
  const evento: Evento = {
    id: 'ev1',
    nome: 'Jantar dos Amigos',
    data_inicio: '2026-12-29',
    status: 'ativo',
    created_at: '2026-12-29T00:00:00Z',
    updated_at: '2026-12-29T00:00:00Z',
  };

  const participantes: Participante[] = [
    {
      id: 'p1',
      evento_id: 'ev1',
      nome: 'Márcio',
      chave_pix: 'marcio@pix.com',
      created_at: '2026-12-29T00:00:00Z',
    },
    {
      id: 'p2',
      evento_id: 'ev1',
      nome: 'Ana',
      created_at: '2026-12-29T00:00:00Z',
    },
  ];

  it('gera texto WhatsApp com acerto e chave Pix', () => {
    const resumo = calcularResumoEvento(
      participantes,
      [
        {
          id: 'd1',
          evento_id: 'ev1',
          pagador_id: 'p1',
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
              descricao: 'Carne',
              categoria: 'Carnes e Peixes',
              quantidade: 1,
              unidade: 'KG',
              valor_unitario: 100,
              valor_total: 100,
              participantes_ids: ['p1', 'p2'],
            },
          ],
        },
      ],
      []
    );

    const texto = gerarTextoWhatsApp(evento, resumo);
    expect(texto).toContain('*Jantar dos Amigos*');
    expect(texto).toContain('Ana → Márcio');
    expect(texto).toContain('marcio@pix.com');
  });

  it('valida round-trip de pacote JSON de evento', () => {
    const pacote = gerarPacoteEventoJson(evento, participantes, [], []);
    const validado = validarPacoteEventoJson(JSON.parse(JSON.stringify(pacote)));
    expect(validado.evento.nome).toBe('Jantar dos Amigos');
    expect(validado.participantes).toHaveLength(2);
  });

  it('rejeita JSON inválido', () => {
    expect(() => validarPacoteEventoJson({ foo: 'bar' })).toThrow();
  });
});
