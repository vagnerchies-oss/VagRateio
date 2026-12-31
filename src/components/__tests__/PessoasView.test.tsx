import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Participante } from '../../types';
import { PessoasView } from '../PessoasView';

afterEach(cleanup);

const baseParticipantes: Participante[] = [
  {
    id: 'p1',
    evento_id: 'ev1',
    nome: 'Ana',
    chave_pix: 'ana@email.com',
    created_at: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'p2',
    evento_id: 'ev1',
    nome: 'Bruno',
    created_at: '2026-12-01T10:01:00.000Z',
  },
];

function renderView(overrides: Partial<React.ComponentProps<typeof PessoasView>> = {}) {
  const props: React.ComponentProps<typeof PessoasView> = {
    eventoId: 'ev1',
    participantes: baseParticipantes,
    despesas: [],
    adiantamentos: [],
    encerrado: false,
    onSalvarParticipante: vi.fn().mockResolvedValue(undefined),
    onExcluirParticipante: vi.fn().mockResolvedValue(undefined),
    onSalvarAdiantamentos: vi.fn().mockResolvedValue(undefined),
    onExcluirAdiantamento: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return { ...render(<PessoasView {...props} />), props };
}

describe('PessoasView - edição inline de participantes', () => {
  it('permite editar nome e inserir chave Pix', async () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole('button', { name: /Participantes \(2\)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Editar Bruno' }));

    const nomeInput = screen.getByLabelText('Nome');
    const pixInput = screen.getByLabelText('Chave Pix (opcional)');

    fireEvent.change(nomeInput, { target: { value: 'Bruno Silva' } });
    fireEvent.change(pixInput, { target: { value: '11999999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(props.onSalvarParticipante).toHaveBeenCalledWith({
        ...baseParticipantes[1],
        nome: 'Bruno Silva',
        chave_pix: '11999999999',
      });
    });
  });

  it('permite remover a chave Pix pelo botão rápido de limpar', async () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole('button', { name: /Participantes \(2\)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Editar Ana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover chave Pix' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(props.onSalvarParticipante).toHaveBeenCalledWith({
        ...baseParticipantes[0],
        nome: 'Ana',
        chave_pix: undefined,
      });
    });
  });

  it('valida nome vazio e nome duplicado ao editar', async () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole('button', { name: /Participantes \(2\)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Editar Bruno' }));
    const nomeInput = screen.getByLabelText('Nome');

    fireEvent.change(nomeInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Informe o nome do participante.')).toBeTruthy();

    fireEvent.change(nomeInput, { target: { value: 'ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Já existe um participante com este nome.')).toBeTruthy();

    expect(props.onSalvarParticipante).not.toHaveBeenCalled();
  });

  it('cancela a edição ao pressionar Escape', () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole('button', { name: /Participantes \(2\)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Editar Ana' }));
    const nomeInput = screen.getByLabelText('Nome');
    fireEvent.change(nomeInput, { target: { value: 'Outro Nome' } });
    fireEvent.keyDown(nomeInput, { key: 'Escape' });

    expect(screen.queryByLabelText('Nome')).toBeNull();
    expect(screen.getByText('Ana')).toBeTruthy();
    expect(props.onSalvarParticipante).not.toHaveBeenCalled();
  });

  it('oculta botão de editar quando o evento está encerrado', () => {
    renderView({ encerrado: true });

    expect(screen.queryByRole('button', { name: 'Editar Ana' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar Bruno' })).toBeNull();
  });
});

describe('PessoasView - adiantamento do próprio destinatário', () => {
  it('permite selecionar o próprio destinatário como enviante (individual e via Todos)', async () => {
    const { props } = renderView();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));

    // Destino inicial é Ana (primeiro participante); ela deve aparecer como opção de enviante
    const chipAna = screen.getByRole('button', { name: /Ana \(destino\)/i });
    expect(chipAna).toBeTruthy();

    fireEvent.click(chipAna);

    const valorInput = screen.getByPlaceholderText('0,00');
    fireEvent.change(valorInput, { target: { value: '5000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar adiantamento' }));

    await waitFor(() => {
      expect(props.onSalvarAdiantamentos).toHaveBeenCalledTimes(1);
    });

    const salvo = vi.mocked(props.onSalvarAdiantamentos).mock.calls[0][0];
    expect(salvo).toHaveLength(1);
    expect(salvo[0].origem_id).toBe('p1');
    expect(salvo[0].destino_id).toBe('p1');
    expect(salvo[0].valor).toBe(50);
  });

  it('exibe a soma atual dos adiantamentos no cabeçalho do card', () => {
    renderView({
      adiantamentos: [
        {
          id: 'a1',
          evento_id: 'ev1',
          origem_id: 'p1',
          destino_id: 'p1',
          valor: 50.25,
          data: '2026-12-29',
          forma_pagamento: 'PIX',
          created_at: '2026-12-29T00:00:00Z',
        },
        {
          id: 'a2',
          evento_id: 'ev1',
          origem_id: 'p2',
          destino_id: 'p1',
          valor: 74.75,
          data: '2026-12-29',
          forma_pagamento: 'PIX',
          created_at: '2026-12-29T00:01:00Z',
        },
      ],
    });

    expect(screen.getByText(/R\$\s*125,00/)).toBeTruthy();
  });

  it('permite editar motivo/observação de um adiantamento existente', async () => {
    const adiantamento = {
      id: 'a-edit',
      evento_id: 'ev1',
      origem_id: 'p2',
      destino_id: 'p1',
      valor: 600,
      data: '2026-12-29',
      forma_pagamento: 'PIX' as const,
      created_at: '2026-12-29T00:00:00Z',
    };
    const { props } = renderView({ adiantamentos: [adiantamento] });
    fireEvent.click(screen.getByRole('button', { name: /Adiantamentos \(1\)/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Editar adiantamento de Bruno' }));
    const obsInput = screen.getByLabelText('Motivo / Observação (opcional)');
    fireEvent.change(obsInput, { target: { value: 'Adiantamento geral' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(props.onSalvarAdiantamentos).toHaveBeenCalledWith([
        {
          ...adiantamento,
          observacoes: 'Adiantamento geral',
        },
      ]);
    });
  });

  it('permite cadastrar participantes em lote ignorando duplicados', async () => {
    const onSalvarParticipantes = vi.fn().mockResolvedValue(undefined);
    renderView({ onSalvarParticipantes });

    fireEvent.click(screen.getByRole('button', { name: /Adicionar em lote/i }));
    const textarea = screen.getByLabelText(/Cole os nomes/i);
    fireEvent.change(textarea, {
      target: { value: 'Ana\nCarlos;11999999999\nDani\nCarlos' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Importar \(2\)/i }));

    await waitFor(() => {
      expect(onSalvarParticipantes).toHaveBeenCalledTimes(1);
    });
    const lista = onSalvarParticipantes.mock.calls[0][0];
    expect(lista).toHaveLength(2);
    expect(lista[0].nome).toBe('Carlos');
    expect(lista[0].chave_pix).toBe('11999999999');
    expect(lista[1].nome).toBe('Dani');
  });
});
