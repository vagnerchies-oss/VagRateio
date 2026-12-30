import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Adiantamento, Despesa, Evento, Participante } from '../../types';
import { calcularResumoEvento } from '../../lib/split';
import { RelatoriosView } from '../RelatoriosView';

afterEach(cleanup);

const evento: Evento = {
  id: 'ev1',
  nome: 'Viagem Praia',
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
        descricao: 'Água',
        categoria: 'Bebidas',
        quantidade: 2,
        unidade: 'LT',
        valor_unitario: 50,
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
    valor_total: 120,
    origem: 'manual',
    created_at: '2026-12-29T00:01:00Z',
    updated_at: '2026-12-29T00:01:00Z',
    itens: [
      {
        id: 'i2',
        descricao: 'Barril de chopp',
        categoria: 'Bebidas Alcoólicas',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 120,
        valor_total: 120,
        participantes_ids: ['p1', 'p2'],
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
    valor: 40,
    data: '2026-12-29',
    forma_pagamento: 'PIX',
    created_at: '2026-12-29T00:00:00Z',
  },
];

describe('RelatoriosView', () => {
  it('navega entre sub-relatórios e aciona window.print ao clicar em Imprimir / PDF', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const resumo = calcularResumoEvento(participantes, despesas, adiantamentos);

    render(
      <RelatoriosView
        evento={evento}
        participantes={participantes}
        despesas={despesas}
        adiantamentos={adiantamentos}
        resumo={resumo}
      />
    );

    // Começa no Relatório Geral com tudo consolidado
    expect(screen.getByText('Relatório Geral do Evento')).toBeTruthy();
    expect(screen.getByText('Total Pago')).toBeTruthy();
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.getByText('Chopp')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Adiantamentos Gerais \(1\)/i })).toBeTruthy();
    expect(screen.getByText('Acerto de Contas Sugerido')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Categorias & Itens' }));
    expect(screen.getByText('Gastos por Categoria e Item')).toBeTruthy();
    expect(screen.getByText('Água')).toBeTruthy();
    expect(screen.getByText('Barril de chopp')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Por Pessoa' }));
    expect(screen.getByText('Detalhamento por Pessoa')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Adiantamentos \(1\)/i }));
    expect(screen.getByText('Relatório de Adiantamentos')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Pendentes \(1\)/i }));
    expect(screen.getByText('Chopp')).toBeTruthy();
    expect(screen.getByText(/Sem pagador definido/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    printSpy.mockRestore();
  });
});
