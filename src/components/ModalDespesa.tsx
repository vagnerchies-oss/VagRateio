import React, { useState } from 'react';
import { CalendarDays, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  FORMAS_PAGAMENTO,
  UNIDADES_ITEM,
  type AnexoArquivo,
  type Despesa,
  type FormaPagamento,
  type ItemDespesa,
  type PagamentoParcialDespesa,
  type Participante,
  type StatusDespesa,
} from '../types';
import { CATEGORIAS_EVENTO, autoCategorizarItem } from '../lib/categories';
import { obterDataLocalHoje } from '../lib/date';
import { formatarBRL, somarValores, arredondarMoeda, dividirValor } from '../lib/money';
import { obterAnexosDespesa } from '../lib/image';
import { gerarId } from '../lib/storage';
import { AnexosEditor } from './AnexosEditor';
import { CurrencyInput } from './CurrencyInput';
import { MatrizRefeicoesModal } from './MatrizRefeicoesModal';

interface ModalDespesaProps {
  eventoId: string;
  participantes: Participante[];
  despesaInicial?: Despesa | null;
  onSalvar: (despesa: Despesa) => Promise<void>;
  onFechar: () => void;
}

export function ModalDespesa({
  eventoId,
  participantes,
  despesaInicial,
  onSalvar,
  onFechar,
}: ModalDespesaProps) {
  const todosIds = participantes.map((p) => p.id);
  const idsSemCotaFixa = participantes
    .filter((p) => !(p.cota_fixa && p.cota_fixa > 0))
    .map((p) => p.id);
  const idsPadraoRateio = idsSemCotaFixa.length > 0 ? idsSemCotaFixa : todosIds;

  const [status, setStatus] = useState<StatusDespesa>(
    despesaInicial?.status ?? 'paga'
  );
  const [estabelecimento, setEstabelecimento] = useState(
    despesaInicial?.estabelecimento ?? ''
  );
  const [pagadorId, setPagadorId] = useState(
    despesaInicial?.pagador_id !== undefined
      ? despesaInicial.pagador_id
      : participantes[0]?.id ?? ''
  );
  const [dataDespesa, setDataDespesa] = useState(
    despesaInicial?.data_despesa ?? obterDataLocalHoje()
  );
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>(
    despesaInicial?.forma_pagamento ?? 'PIX'
  );
  const [observacoes, setObservacoes] = useState(despesaInicial?.observacoes ?? '');
  const [salvando, setSalvando] = useState(false);
  const [itens, setItens] = useState<ItemDespesa[]>(
    despesaInicial?.itens && despesaInicial.itens.length > 0
      ? despesaInicial.itens.map((i) => ({ ...i, participantes_ids: [...i.participantes_ids] }))
      : [
          {
            id: gerarId(),
            descricao: '',
            categoria: 'Outros',
            quantidade: 1,
            unidade: 'UN',
            valor_unitario: 0,
            valor_total: 0,
            participantes_ids: [...idsPadraoRateio],
          },
        ]
  );
  const [erro, setErro] = useState('');
  const [buscaParticipante, setBuscaParticipante] = useState('');
  const [itemMatrizId, setItemMatrizId] = useState<string | null>(null);
  const [anexos, setAnexos] = useState<AnexoArquivo[]>(() =>
    despesaInicial ? obterAnexosDespesa(despesaInicial) : []
  );
  const [pagamentosParciais, setPagamentosParciais] = useState<PagamentoParcialDespesa[]>(() =>
    despesaInicial?.pagamentos_parciais
      ? despesaInicial.pagamentos_parciais.map((pp) => ({
          ...pp,
          anexos: pp.anexos ? [...pp.anexos] : undefined,
        }))
      : []
  );

  const totalCalculado = somarValores(itens.map((i) => i.valor_total));
  const totalPagamentosParciais = somarValores(pagamentosParciais.map((pp) => pp.valor));
  const saldoRestanteFornecedor = Math.max(0, arredondarMoeda(totalCalculado - totalPagamentosParciais));

  const adicionarPagamentoParcial = () => {
    setPagamentosParciais((prev) => [
      ...prev,
      {
        id: gerarId(),
        pagador_id: pagadorId || participantes[0]?.id || '',
        valor: 0,
        data: obterDataLocalHoje(),
        forma_pagamento: 'PIX',
        observacoes: '',
        anexos: [],
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const atualizarPagamentoParcial = (
    id: string,
    patch: Partial<PagamentoParcialDespesa>
  ) => {
    setPagamentosParciais((prev) =>
      prev.map((pp) => (pp.id === id ? { ...pp, ...patch } : pp))
    );
  };

  const removerPagamentoParcial = (id: string) => {
    setPagamentosParciais((prev) => prev.filter((pp) => pp.id !== id));
  };

  const atualizarItem = (id: string, patch: Partial<ItemDespesa>) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const atualizado = { ...item, ...patch };
        if (patch.descricao !== undefined && !despesaInicial && item.categoria === 'Outros') {
          const auto = autoCategorizarItem(patch.descricao);
          if (auto !== 'Outros') atualizado.categoria = auto;
        }
        if (patch.valor_total !== undefined) {
          atualizado.valor_unitario =
            atualizado.quantidade > 0
              ? dividirValor(atualizado.valor_total, atualizado.quantidade)
              : atualizado.valor_total;
        }
        return atualizado;
      })
    );
  };

  const toggleParticipanteItem = (itemId: string, partId: string) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const existe = item.participantes_ids.includes(partId);
        if (existe && item.participantes_ids.length === 1) return item; // mantém ao menos 1
        return {
          ...item,
          participantes_ids: existe
            ? item.participantes_ids.filter((id) => id !== partId)
            : [...item.participantes_ids, partId],
        };
      })
    );
  };

  const aplicarParticipantesATodos = (ids: string[]) => {
    if (ids.length === 0) return;
    setItens((prev) => prev.map((item) => ({ ...item, participantes_ids: [...ids] })));
  };

  const adicionarItem = (ajusteDesconto = false) => {
    setItens((prev) => [
      ...prev,
      {
        id: gerarId(),
        descricao: ajusteDesconto ? 'Desconto / Ajuste' : '',
        categoria: ajusteDesconto ? 'Desconto / Ajuste' : 'Outros',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: 0,
        valor_total: 0,
        participantes_ids: [...idsPadraoRateio],
      },
    ]);
  };

  const removerItem = (id: string) => {
    if (itens.length <= 1) return;
    setItens((prev) => prev.filter((i) => i.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    if (status === 'paga' && (!pagadorId || !participantes.some((p) => p.id === pagadorId))) {
      setErro('Selecione quem pagou esta despesa.');
      return;
    }

    const itensValidos = itens.filter((i) => i.valor_total !== 0);
    if (itensValidos.length === 0) {
      setErro('Informe o valor de pelo menos um item.');
      return;
    }

    for (const item of itensValidos) {
      if (item.participantes_ids.length === 0) {
        setErro('Todo item precisa ter pelo menos 1 participante no rateio.');
        return;
      }
    }

    const agora = new Date().toISOString();
    const tituloFinal =
      estabelecimento.trim() ||
      itensValidos[0].descricao.trim() ||
      'Despesa do evento';

    const valorTotalFinal = arredondarMoeda(somarValores(itensValidos.map((i) => i.valor_total)));
    const parciaisValidos = pagamentosParciais
      .filter((pp) => pp.valor > 0 && pp.pagador_id)
      .map((pp) => ({
        ...pp,
        observacoes: pp.observacoes?.trim() || undefined,
        anexos: pp.anexos && pp.anexos.length > 0 ? pp.anexos : undefined,
      }));
    const somaParciais = arredondarMoeda(somarValores(parciaisValidos.map((pp) => pp.valor)));
    if (status === 'pendente' && somaParciais > valorTotalFinal) {
      setErro(
        `A soma dos pagamentos parciais (${formatarBRL(somaParciais)}) não pode ultrapassar o total da despesa (${formatarBRL(valorTotalFinal)}).`
      );
      return;
    }

    const despesa: Despesa = {
      id: despesaInicial?.id ?? gerarId(),
      evento_id: eventoId,
      pagador_id: pagadorId,
      status,
      estabelecimento: tituloFinal,
      data_despesa: dataDespesa,
      forma_pagamento: formaPagamento,
      valor_total: valorTotalFinal,
      origem: despesaInicial?.origem ?? 'manual',
      observacoes: observacoes.trim() || undefined,
      anexos: anexos.length > 0 ? anexos : undefined,
      foto_comprovante: undefined,
      comprovante_nome: undefined,
      pagamentos_parciais: parciaisValidos.length > 0 ? parciaisValidos : undefined,
      itens: itensValidos.map((i) => ({
        ...i,
        descricao: i.descricao.trim() || tituloFinal,
      })),
      created_at: despesaInicial?.created_at ?? agora,
      updated_at: agora,
    };

    setSalvando(true);
    try {
      await onSalvar(despesa);
      onFechar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao salvar despesa.');
    } finally {
      setSalvando(false);
    }
  };

  const toggleModoPesoItem = (itemId: string, usarPesos: boolean) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        if (!usarPesos) {
          return { ...item, pesos: undefined };
        }
        const pesos: Record<string, number> = {};
        for (const pid of item.participantes_ids) {
          pesos[pid] = item.pesos?.[pid] ?? 1;
        }
        return { ...item, pesos };
      })
    );
  };

  const atualizarPesoItem = (itemId: string, partId: string, peso: number) => {
    const pesoLimpo = Math.max(0, Number.isFinite(peso) ? peso : 0);
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const pesos = { ...(item.pesos ?? {}), [partId]: pesoLimpo };
        const ids = Object.entries(pesos)
          .filter(([, v]) => v > 0)
          .map(([id]) => id);
        return {
          ...item,
          pesos,
          participantes_ids: ids.length > 0 ? ids : item.participantes_ids,
        };
      })
    );
  };

  const itemMatrizAtual = itemMatrizId ? itens.find((i) => i.id === itemMatrizId) : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#0c131f] border border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">
              {despesaInicial ? 'Editar Despesa' : 'Nova Despesa'}
            </h2>
            <p className="text-xs text-slate-400">
              Total:{' '}
              <span className="font-mono font-semibold text-cyan-400 tabular-nums">
                {formatarBRL(totalCalculado)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {erro && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {erro}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Situação do pagamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStatus('paga');
                    setErro('');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    status === 'paga'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Paga
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('pendente');
                    setErro('');
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    status === 'pendente'
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Pendente (a pagar)
                </button>
              </div>
              {status === 'pendente' && (
                <p className="mt-1.5 text-[11px] text-amber-300/90">
                  Não entra no acerto de contas até ser marcada como paga.
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Descrição / Estabelecimento
              </label>
              <input
                type="text"
                value={estabelecimento}
                onChange={(e) => setEstabelecimento(e.target.value)}
                placeholder="Ex.: Aluguel do salão, Reserva Hotel, Açougue"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {status === 'pendente'
                  ? 'Responsável pelo pagamento (opcional)'
                  : 'Quem pagou? *'}
              </label>
              <select
                value={pagadorId}
                onChange={(e) => setPagadorId(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
              >
                <option value="">
                  {status === 'pendente' ? 'A definir' : 'Selecione quem pagou'}
                </option>
                {participantes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Data</label>
                <input
                  type="date"
                  value={dataDespesa}
                  onChange={(e) => setDataDespesa(e.target.value)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Pagamento</label>
                <select
                  value={formaPagamento}
                  onChange={(e) => setFormaPagamento(e.target.value as FormaPagamento)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2 py-2.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                >
                  {FORMAS_PAGAMENTO.map((fp) => (
                    <option key={fp} value={fp}>
                      {fp}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Lista de Itens */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Itens e Rateio ({itens.length})
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => adicionarItem(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-medium"
                >
                  + Desconto/Ajuste
                </button>
                <button
                  type="button"
                  onClick={() => adicionarItem(false)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Item
                </button>
              </div>
            </div>

            {itens.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={item.descricao}
                      onChange={(e) => atualizarItem(item.id, { descricao: e.target.value })}
                      placeholder={itens.length === 1 ? 'Descrição do gasto (opcional)' : `Item ${idx + 1}`}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                  {itens.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removerItem(item.id)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30"
                      title="Remover item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-5 sm:col-span-4">
                    <select
                      value={item.categoria}
                      onChange={(e) => atualizarItem(item.id, { categoria: e.target.value })}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                    >
                      {CATEGORIAS_EVENTO.map((c) => (
                        <option key={c.nome} value={c.nome}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-3 sm:col-span-3 flex gap-1">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      max="10000"
                      value={item.quantidade}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        atualizarItem(item.id, {
                          quantidade: Number.isFinite(val) ? Math.min(10000, Math.max(0.01, val)) : 1,
                        });
                      }}
                      aria-label="Quantidade"
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs font-mono text-white text-center focus:border-cyan-500 focus:outline-none"
                    />
                    <select
                      value={item.unidade}
                      onChange={(e) => atualizarItem(item.id, { unidade: e.target.value })}
                      className="hidden sm:block rounded-lg bg-slate-950 border border-slate-800 px-1 text-[10px] text-slate-300"
                    >
                      {UNIDADES_ITEM.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4 sm:col-span-5">
                    <CurrencyInput
                      value={item.valor_total}
                      onChange={(v) => atualizarItem(item.id, { valor_total: v })}
                      allowNegative
                      className="text-xs py-2"
                    />
                  </div>
                </div>

                {/* Participantes deste item */}
                <div className="pt-1 border-t border-slate-800/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                      <Users className="w-3 h-3" />
                      Dividir entre ({item.participantes_ids.length}/{participantes.length})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-[10px]">
                        <button
                          type="button"
                          onClick={() => toggleModoPesoItem(item.id, false)}
                          className={`px-2 py-0.5 font-medium ${
                            !item.pesos
                              ? 'bg-cyan-600/30 text-cyan-200'
                              : 'bg-slate-950 text-slate-400 hover:text-white'
                          }`}
                        >
                          Igual
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleModoPesoItem(item.id, true)}
                          className={`px-2 py-0.5 font-medium ${
                            item.pesos
                              ? 'bg-cyan-600/30 text-cyan-200'
                              : 'bg-slate-950 text-slate-400 hover:text-white'
                          }`}
                        >
                          Por cotas
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setItemMatrizId(item.id)}
                        className="inline-flex items-center gap-1 text-[10px] text-teal-300 hover:underline"
                      >
                        <CalendarDays className="w-3 h-3" /> Matriz
                      </button>
                      {!item.pesos && item.participantes_ids.length < participantes.length && (
                        <button
                          type="button"
                          onClick={() => atualizarItem(item.id, { participantes_ids: [...todosIds] })}
                          className="text-[10px] text-cyan-400 hover:underline"
                        >
                          Todos
                        </button>
                      )}
                      {itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => aplicarParticipantesATodos(item.participantes_ids)}
                          className="text-[10px] text-emerald-400 hover:underline"
                        >
                          Aplicar a todos
                        </button>
                      )}
                    </div>
                  </div>
                  {participantes.length > 8 && (
                    <div className="relative mb-2">
                      <Search className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={buscaParticipante}
                        onChange={(e) => setBuscaParticipante(e.target.value)}
                        placeholder="Filtrar pessoa..."
                        aria-label="Filtrar participante no item"
                        className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-7 pr-7 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                      />
                      {buscaParticipante && (
                        <button
                          type="button"
                          onClick={() => setBuscaParticipante('')}
                          aria-label="Limpar filtro"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                  {item.pesos ? (
                    <div className="space-y-2">
                      {(() => {
                        const somaCotas = Object.values(item.pesos).reduce(
                          (acc, v) => acc + (Number(v) || 0),
                          0
                        );
                        return (
                          <p className="text-[10px] text-slate-400 font-mono">
                            Total de cotas: <strong className="text-cyan-300">{somaCotas}</strong>
                            {somaCotas > 0 && item.valor_total !== 0
                              ? ` · ${formatarBRL(item.valor_total / somaCotas)}/cota`
                              : ''}
                          </p>
                        );
                      })()}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {participantes
                          .filter((p) => {
                            const termo = buscaParticipante.trim().toLowerCase();
                            return !termo || p.nome.toLowerCase().includes(termo);
                          })
                          .map((p) => {
                            const peso = item.pesos?.[p.id] ?? 0;
                            return (
                              <div
                                key={p.id}
                                className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                                  peso > 0
                                    ? 'bg-cyan-500/10 border-cyan-500/40 text-white'
                                    : 'bg-slate-950 border-slate-800 text-slate-500'
                                }`}
                              >
                                <span className="truncate">{p.nome}</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  value={peso}
                                  onChange={(e) =>
                                    atualizarPesoItem(item.id, p.id, Number(e.target.value))
                                  }
                                  aria-label={`Cotas de ${p.nome}`}
                                  className="w-12 rounded bg-slate-900 border border-slate-700 px-1 py-0.5 text-center font-mono text-[11px] text-white focus:border-cyan-500 focus:outline-none"
                                />
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {participantes
                        .filter((p) => {
                          const termo = buscaParticipante.trim().toLowerCase();
                          return !termo || p.nome.toLowerCase().includes(termo);
                        })
                        .map((p) => {
                          const ativo = item.participantes_ids.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => toggleParticipanteItem(item.id, p.id)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                                ativo
                                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/50'
                                  : 'bg-slate-950 text-slate-500 border-slate-800 line-through'
                              }`}
                            >
                              {p.nome}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {status === 'pendente' && (
            <div className="rounded-xl bg-emerald-950/20 border border-emerald-500/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-emerald-200">
                    Pagamentos parciais ao fornecedor (opcional)
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Registre valores já pagos (ex.: R$ 400,00 pelo caixa). Eles já entram na cota e abatem o saldo de quem pagou.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={adicionarPagamentoParcial}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar pagamento parcial
                </button>
              </div>

              {pagamentosParciais.length > 0 && (
                <>
                  <div className="text-[11px] font-mono flex flex-wrap gap-3 text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-1.5">
                    <span>
                      Pago: <strong className="text-emerald-300">{formatarBRL(totalPagamentosParciais)}</strong>
                    </span>
                    <span>
                      Falta ao fornecedor:{' '}
                      <strong className="text-amber-300">{formatarBRL(saldoRestanteFornecedor)}</strong>
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {pagamentosParciais.map((pp, idx) => (
                      <div
                        key={pp.id}
                        className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-300">
                            Pagamento parcial #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removerPagamentoParcial(pp.id)}
                            aria-label={`Remover pagamento parcial ${idx + 1}`}
                            className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Quem pagou?
                            </label>
                            <select
                              value={pp.pagador_id}
                              onChange={(e) =>
                                atualizarPagamentoParcial(pp.id, { pagador_id: e.target.value })
                              }
                              aria-label={`Quem pagou o pagamento parcial ${idx + 1}`}
                              className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                            >
                              {participantes.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.nome}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Valor pago
                            </label>
                            <CurrencyInput
                              value={pp.valor}
                              onChange={(v) => atualizarPagamentoParcial(pp.id, { valor: v })}
                              className="text-xs py-2"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Data
                            </label>
                            <input
                              type="date"
                              value={pp.data}
                              onChange={(e) =>
                                atualizarPagamentoParcial(pp.id, { data: e.target.value })
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Forma
                            </label>
                            <select
                              value={pp.forma_pagamento}
                              onChange={(e) =>
                                atualizarPagamentoParcial(pp.id, {
                                  forma_pagamento: e.target.value as FormaPagamento,
                                })
                              }
                              className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                            >
                              {FORMAS_PAGAMENTO.map((fp) => (
                                <option key={fp} value={fp}>
                                  {fp}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={pp.observacoes ?? ''}
                          onChange={(e) =>
                            atualizarPagamentoParcial(pp.id, { observacoes: e.target.value })
                          }
                          placeholder="Observação (opcional, ex.: PIX para fornecedor)"
                          className="w-full rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                        />

                        <AnexosEditor
                          anexos={pp.anexos ?? []}
                          onChange={(novos) =>
                            atualizarPagamentoParcial(pp.id, { anexos: novos })
                          }
                          tituloObjeto={`${estabelecimento.trim() || 'Despesa'} — Pagamento parcial #${idx + 1}`}
                          tipoPadrao="comprovante_pix"
                          label="Comprovante PIX deste pagamento parcial (imagem ou PDF)"
                          corDestaque="teal"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Observações (opcional)
            </label>
            <input
              type="text"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Detalhes extras..."
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <AnexosEditor
            anexos={anexos}
            onChange={setAnexos}
            tituloObjeto={estabelecimento.trim() || 'Despesa do evento'}
            tipoPadrao="comprovante_pix"
          />
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-[#080d14]/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onFechar}
            className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={salvando}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-cyan-600/20"
          >
            {salvando ? 'Salvando...' : `Salvar (${formatarBRL(totalCalculado)})`}
          </button>
        </div>
      </form>

      {itemMatrizAtual && (
        <MatrizRefeicoesModal
          participantes={participantes}
          valorItem={itemMatrizAtual.valor_total}
          pesosIniciais={itemMatrizAtual.pesos}
          onAplicar={(pesos, ids) =>
            atualizarItem(itemMatrizAtual.id, { pesos, participantes_ids: ids })
          }
          onFechar={() => setItemMatrizId(null)}
        />
      )}
    </div>
  );
}
