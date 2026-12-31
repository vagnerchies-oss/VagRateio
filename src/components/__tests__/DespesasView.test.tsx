import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Adiantamento, Despesa, Participante } from '../../types';
import { DespesasView } from '../DespesasView';

afterEach(cleanup);

const participantes: Participante[] = [
  { id: 'p1', evento_id: 'ev1', nome: 'Ana', created_at: '2026-12-01T10:00:00Z' },
  { id: 'p2', evento_id: 'ev1', nome: 'João', created_at: '2026-12-01T10:01:00Z' },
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
    created_at: '2026-12-29T10:00:00Z',
    updated_at: '2026-12-29T10:00:00Z',
    itens: [
      {
        id: 'i1',
        descricao: 'Comidas',
        categoria: 'Alimentação',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 100,
        valor_total: 100,
        participantes_ids: ['p1', 'p2'],
      },
    ],
  },
  {
    id: 'd2',
    evento_id: 'ev1',
    pagador_id: 'p2',
    status: 'pendente',
    estabelecimento: 'Camisetas',
    data_despesa: '2026-12-29',
    forma_pagamento: 'PIX',
    valor_total: 200,
    origem: 'manual',
    created_at: '2026-12-29T11:00:00Z',
    updated_at: '2026-12-29T11:00:00Z',
    itens: [
      {
        id: 'i2',
        descricao: 'Camiseta',
        categoria: 'Outros',
        quantidade: 2,
        unidade: 'UN',
        valor_unitario: 100,
        valor_total: 200,
        participantes_ids: ['p1', 'p2'],
      },
    ],
  },
  {
    id: 'd3',
    evento_id: 'ev1',
    pagador_id: '',
    status: 'pendente',
    estabelecimento: 'Chopp',
    data_despesa: '2026-12-29',
    forma_pagamento: 'PIX',
    valor_total: 150,
    origem: 'manual',
    created_at: '2026-12-29T12:00:00Z',
    updated_at: '2026-12-29T12:00:00Z',
    itens: [
      {
        id: 'i3',
        descricao: 'Barril',
        categoria: 'Bebidas Alcoólicas',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 150,
        valor_total: 150,
        participantes_ids: ['p1', 'p2'],
      },
    ],
  },
];

function renderView(overrides: Partial<React.ComponentProps<typeof DespesasView>> = {}) {
  const props: React.ComponentProps<typeof DespesasView> = {
    participantes,
    despesas,
    adiantamentos: [],
    encerrado: false,
    onNovaDespesa: vi.fn(),
    onEditarDespesa: vi.fn(),
    onMarcarDespesaPaga: vi.fn().mockResolvedValue(undefined),
    onTogglePagamentoParcial: vi.fn().mockResolvedValue(undefined),
    onExcluirDespesa: vi.fn().mockResolvedValue(undefined),
    onIrParaScan: vi.fn(),
    ...overrides,
  };
  return { ...render(<DespesasView {...props} />), props };
}

describe('DespesasView - despesas pendentes', () => {
  it('mostra status Pendente, responsável ou pagador a definir', () => {
    renderView();

    expect(screen.getAllByText('Pendente')).toHaveLength(2);
    expect(screen.getByText(/Resp\.:/i, { selector: 'p' })).toBeTruthy();
    expect(screen.getByText('Pagador a definir', { selector: 'span' })).toBeTruthy();
  });

  it('filtra despesas por status pendentes e pagas', () => {
    renderView();

    const filtroStatus = screen.getByLabelText('Filtrar por status');
    fireEvent.change(filtroStatus, { target: { value: 'pendentes' } });
    expect(screen.queryByText('Mercado')).toBeNull();
    expect(screen.getByText('Camisetas')).toBeTruthy();
    expect(screen.getByText('Chopp')).toBeTruthy();

    fireEvent.change(filtroStatus, { target: { value: 'pagas' } });
    expect(screen.getByText('Mercado')).toBeTruthy();
    expect(screen.queryByText('Camisetas')).toBeNull();
    expect(screen.queryByText('Chopp')).toBeNull();
  });

  it('marca como paga diretamente quando há responsável definido', async () => {
    const { props } = renderView();

    fireEvent.click(screen.getByText('Camisetas'));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como paga' }));

    await waitFor(() => {
      expect(props.onMarcarDespesaPaga).toHaveBeenCalledWith(despesas[1], false);
    });
  });

  it('abre edição para definir pagador ao marcar como paga despesa sem responsável', () => {
    const { props } = renderView();

    fireEvent.click(screen.getByText('Chopp'));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como paga' }));

    expect(props.onMarcarDespesaPaga).not.toHaveBeenCalled();
    expect(props.onEditarDespesa).toHaveBeenCalledWith({
      ...despesas[2],
      status: 'paga',
    });
  });

  it('permite registrar e desfazer pagamento parcial de quem já pagou a cota', async () => {
    const adExistente: Adiantamento = {
      id: 'ad-ana',
      evento_id: 'ev1',
      origem_id: 'p1',
      destino_id: 'p2',
      valor: 100,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      despesa_id: 'd2',
      observacoes: 'Ref.: Camisetas',
      created_at: '2026-12-29T11:30:00Z',
    };

    const { props } = renderView({ adiantamentos: [adExistente] });

    // Badge de progresso no card fechado
    expect(screen.getByText('1/2 pagaram')).toBeTruthy();

    // Expande a despesa das camisetas (responsável: João p2)
    fireEvent.click(screen.getByText('Camisetas'));
    const toggleQuemPagou = screen.getByRole('button', { name: /Quem já pagou \(1\/2\)/i });
    expect(toggleQuemPagou).toBeTruthy();

    // Minimizada por padrão: botões das pessoas ainda não aparecem
    expect(screen.queryByRole('button', { name: 'Desfazer pagamento de Ana' })).toBeNull();

    // Abre a lista de quem já pagou
    fireEvent.click(toggleQuemPagou);

    // Desfaz pagamento de Ana
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Ana' }));
    await waitFor(() => {
      expect(props.onTogglePagamentoParcial).toHaveBeenCalledWith(
        despesas[1],
        'p1',
        100,
        'p2',
        true,
        adExistente
      );
    });

    // Registra pagamento de João
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pagamento de João' }));
    await waitFor(() => {
      expect(props.onTogglePagamentoParcial).toHaveBeenCalledWith(
        despesas[1],
        'p2',
        100,
        'p2',
        false
      );
    });
  });

  it('pergunta se deve remover ou manter pagamentos parciais ao marcar como paga', async () => {
    const adParcial: Adiantamento = {
      id: 'ad-ana',
      evento_id: 'ev1',
      origem_id: 'p1',
      destino_id: 'p2',
      valor: 100,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      despesa_id: 'd2',
      observacoes: 'Ref.: Camisetas',
      created_at: '2026-12-29T11:30:00Z',
    };

    const { props } = renderView({ adiantamentos: [adParcial] });

    fireEvent.click(screen.getByText('Camisetas'));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como paga' }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: /Paga com dinheiro do caixa \(remover parciais\)/i })
    );

    await waitFor(() => {
      expect(props.onMarcarDespesaPaga).toHaveBeenCalledWith(despesas[1], true);
    });
  });

  it('permite abrir o modal para anexar comprovante individual de quem já pagou', () => {
    const adParcial: Adiantamento = {
      id: 'ad-ana',
      evento_id: 'ev1',
      origem_id: 'p1',
      destino_id: 'p2',
      valor: 100,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      despesa_id: 'd2',
      observacoes: 'Ref.: Camisetas',
      created_at: '2026-12-29T11:30:00Z',
    };
    const onSalvarAdiantamento = vi.fn().mockResolvedValue(undefined);

    renderView({ adiantamentos: [adParcial], onSalvarAdiantamento });

    fireEvent.click(screen.getByText('Camisetas'));
    fireEvent.click(screen.getByRole('button', { name: /Quem já pagou \(1\/2\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Anexar comprovante de Ana' }));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Comprovante — Ana')).toBeTruthy();
  });

  it('pede confirmação ao desfazer pagamento individual que possui comprovante anexado', async () => {
    const adComAnexo: Adiantamento = {
      id: 'ad-ana-anexo',
      evento_id: 'ev1',
      origem_id: 'p1',
      destino_id: 'p2',
      valor: 100,
      data: '2026-12-29',
      forma_pagamento: 'PIX',
      despesa_id: 'd2',
      observacoes: 'Ref.: Camisetas',
      anexos: [
        {
          id: 'ax1',
          data_url: 'data:image/jpeg;base64,/9j/',
          nome: 'pix-ana.jpg',
          tipo: 'comprovante_pix',
        },
      ],
      created_at: '2026-12-29T11:30:00Z',
    };
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { props } = renderView({ adiantamentos: [adComAnexo] });

    fireEvent.click(screen.getByText('Camisetas'));
    fireEvent.click(screen.getByRole('button', { name: /Quem já pagou \(1\/2\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Ana' }));

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(props.onTogglePagamentoParcial).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Ana' }));
    await waitFor(() => {
      expect(props.onTogglePagamentoParcial).toHaveBeenCalledWith(
        despesas[1],
        'p1',
        100,
        'p2',
        true,
        adComAnexo
      );
    });
    confirmSpy.mockRestore();
  });
});
