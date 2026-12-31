import { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  Adiantamento,
  AnexoArquivo,
  Despesa,
  PagamentoParcialDespesa,
  Participante,
} from '../types';
import { CATEGORIAS_EVENTO, obterCorCategoria } from '../lib/categories';
import { formatarDataBR, obterDataLocalHoje } from '../lib/date';
import {
  isPdfDataUrl,
  labelTipoAnexo,
  obterAnexosAdiantamento,
  obterAnexosDespesa,
} from '../lib/image';
import { deCentavos, formatarBRL, paraCentavos } from '../lib/money';
import { calcularCotasDespesa } from '../lib/split';
import { gerarId } from '../lib/storage';
import { AnexosEditor } from './AnexosEditor';
import { ComprovanteViewerModal } from './ComprovanteViewerModal';
import { CurrencyInput } from './CurrencyInput';

interface DespesasViewProps {
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
  encerrado: boolean;
  onNovaDespesa: () => void;
  onEditarDespesa: (despesa: Despesa) => void;
  onMarcarDespesaPaga: (despesa: Despesa, removerParciais?: boolean) => Promise<void>;
  onTogglePagamentoParcial: (
    despesa: Despesa,
    participanteId: string,
    valor: number,
    destinoId: string,
    jaPago: boolean,
    adiantamentoExistente?: Adiantamento
  ) => Promise<void>;
  onSalvarAdiantamento?: (adiantamento: Adiantamento) => Promise<void>;
  onSalvarDespesa?: (despesa: Despesa) => Promise<void>;
  onExcluirDespesa: (despesaId: string) => Promise<void>;
  onIrParaScan: () => void;
}

export function DespesasView({
  participantes,
  despesas,
  adiantamentos,
  encerrado,
  onNovaDespesa,
  onEditarDespesa,
  onMarcarDespesaPaga,
  onTogglePagamentoParcial,
  onSalvarAdiantamento,
  onSalvarDespesa,
  onExcluirDespesa,
  onIrParaScan,
}: DespesasViewProps) {
  const [filtroPagador, setFiltroPagador] = useState('todos');
  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [filtroStatus, setFiltroStatus] = useState<'todas' | 'pagas' | 'pendentes'>('todas');
  const [expandidaId, setExpandidaId] = useState<string | null>(null);
  const [pagamentosAbertos, setPagamentosAbertos] = useState<Record<string, boolean>>({});
  const [destinoEscolhido, setDestinoEscolhido] = useState<Record<string, string>>({});
  const [fotoModal, setFotoModal] = useState<{
    src: string;
    titulo: string;
    nomeArquivo?: string;
  } | null>(null);
  const [confirmarPaga, setConfirmarPaga] = useState<{
    despesa: Despesa;
    qtdParciais: number;
    totalParciais: number;
  } | null>(null);
  const [anexoParcialModal, setAnexoParcialModal] = useState<{
    adiantamento: Adiantamento;
    despesaNome: string;
    nomePessoa: string;
    anexos: AnexoArquivo[];
  } | null>(null);
  const [anexoDiretoModal, setAnexoDiretoModal] = useState<{
    despesa: Despesa;
    pagamento: PagamentoParcialDespesa;
    nomePessoa: string;
    anexos: AnexoArquivo[];
  } | null>(null);
  const [valorParcialModal, setValorParcialModal] = useState<{
    tipo: 'adiantamento' | 'direto';
    despesa: Despesa;
    nomePessoa: string;
    cota: number;
    valor: number;
    adiantamento?: Adiantamento;
    pagamento?: PagamentoParcialDespesa;
  } | null>(null);
  const [salvandoAnexoParcial, setSalvandoAnexoParcial] = useState(false);

  const mapaNome = useMemo(
    () => new Map(participantes.map((p) => [p.id, p.nome])),
    [participantes]
  );

  const despesasFiltradas = useMemo(() => {
    return despesas.filter((d) => {
      const ehPendente = d.status === 'pendente';
      if (filtroStatus === 'pagas' && ehPendente) return false;
      if (filtroStatus === 'pendentes' && !ehPendente) return false;
      if (filtroPagador === 'a_definir' && d.pagador_id !== '') return false;
      if (
        filtroPagador !== 'todos' &&
        filtroPagador !== 'a_definir' &&
        d.pagador_id !== filtroPagador
      ) {
        return false;
      }
      if (
        filtroCategoria !== 'todas' &&
        !d.itens.some((i) => i.categoria === filtroCategoria)
      ) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      const statusA = a.status === 'pendente' ? 0 : 1;
      const statusB = b.status === 'pendente' ? 0 : 1;
      if (statusA !== statusB) return statusA - statusB;
      return (
        (b.data_despesa ?? '').localeCompare(a.data_despesa ?? '') ||
        (b.created_at ?? '').localeCompare(a.created_at ?? '')
      );
    });
  }, [despesas, filtroPagador, filtroCategoria, filtroStatus]);

  const categoriasUsadas = useMemo(() => {
    const set = new Set<string>();
    for (const d of despesas) {
      for (const i of d.itens) set.add(i.categoria);
    }
    return CATEGORIAS_EVENTO.map((c) => c.nome).filter((nome) => set.has(nome));
  }, [despesas]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-white">Despesas</h2>
          <p className="text-xs text-slate-400">
            {despesas.length} lançamento(s) registrado(s)
          </p>
        </div>

        {!encerrado && participantes.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onIrParaScan}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" /> Cupom
            </button>
            <button
              type="button"
              onClick={onNovaDespesa}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-cyan-600/20"
            >
              <Plus className="w-4 h-4" /> Nova
            </button>
          </div>
        )}
      </div>

      {encerrado && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-center gap-2 text-xs text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          Evento encerrado. Reabra o evento na aba Resumo para adicionar ou editar despesas.
        </div>
      )}

      {participantes.length === 0 ? (
        <div className="rounded-2xl bg-[#0c131f] border border-slate-800 p-6 text-center text-xs text-slate-400">
          Cadastre pelo menos um participante na aba <strong>Pessoas</strong> antes de lançar despesas.
        </div>
      ) : (
        <>
          {/* Filtros */}
          {despesas.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={filtroStatus}
                onChange={(e) =>
                  setFiltroStatus(e.target.value as 'todas' | 'pagas' | 'pendentes')
                }
                aria-label="Filtrar por status"
                className="rounded-xl bg-[#0c131f] border border-slate-800 px-3 py-2 text-xs text-slate-200"
              >
                <option value="todas">Todos os status</option>
                <option value="pagas">Somente pagas</option>
                <option value="pendentes">Somente pendentes</option>
              </select>

              <select
                value={filtroPagador}
                onChange={(e) => setFiltroPagador(e.target.value)}
                aria-label="Filtrar por pagador"
                className="rounded-xl bg-[#0c131f] border border-slate-800 px-3 py-2 text-xs text-slate-200"
              >
                <option value="todos">Todos os pagadores</option>
                <option value="a_definir">Pagador a definir</option>
                {participantes.map((p) => (
                  <option key={p.id} value={p.id}>
                    Pago / resp.: {p.nome}
                  </option>
                ))}
              </select>

              <select
                value={filtroCategoria}
                onChange={(e) => setFiltroCategoria(e.target.value)}
                aria-label="Filtrar por categoria"
                className="rounded-xl bg-[#0c131f] border border-slate-800 px-3 py-2 text-xs text-slate-200"
              >
                <option value="todas">Todas categorias</option>
                {categoriasUsadas.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          {despesasFiltradas.length === 0 ? (
            <div className="rounded-2xl bg-[#0c131f] border border-slate-800 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">
                Nenhuma despesa encontrada
              </p>
              <p className="text-xs text-slate-500">
                Adicione uma despesa manual (ex.: aluguel, hotel, combustível) ou escaneie uma nota fiscal.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {despesasFiltradas.map((d) => {
                const aberta = expandidaId === d.id;
                const ehPendente = d.status === 'pendente';
                const pagador = d.pagador_id
                  ? mapaNome.get(d.pagador_id) ?? 'Desconhecido'
                  : '';
                const cotasDespesa = ehPendente
                  ? calcularCotasDespesa(d, participantes)
                  : new Map<string, number>();
                const pagamentosVinculados = ehPendente
                  ? adiantamentos.filter((a) => a.despesa_id === d.id)
                  : [];
                const parciaisDiretosFornecedor = ehPendente
                  ? (d.pagamentos_parciais ?? []).filter((pp) => Boolean(pp.quitando_participante_id))
                  : [];
                const valorPagoPorPessoaCents = (pid: string) =>
                  pagamentosVinculados
                    .filter((a) => a.origem_id === pid && a.status !== 'previsto')
                    .reduce((acc, a) => acc + paraCentavos(a.valor), 0) +
                  parciaisDiretosFornecedor
                    .filter((pp) => pp.quitando_participante_id === pid)
                    .reduce((acc, pp) => acc + paraCentavos(pp.valor), 0);
                const totalParticipantesCota = cotasDespesa.size;
                // Só conta em "X/Y pagaram" quem quitou o valor integral da própria cota
                const qtdPagosParcial = Array.from(cotasDespesa.entries()).filter(
                  ([pid, cents]) => valorPagoPorPessoaCents(pid) >= cents
                ).length;
                const valorRecebidoCents = Array.from(cotasDespesa.entries()).reduce(
                  (acc, [pid, cents]) => acc + Math.min(cents, valorPagoPorPessoaCents(pid)),
                  0
                );
                const totalDespesaCents = Array.from(cotasDespesa.values()).reduce(
                  (acc, cents) => acc + cents,
                  0
                );
                const anexosDespesa = obterAnexosDespesa(d);
                const parciaisFornecedor = d.pagamentos_parciais ?? [];
                const totalParcialFornecedor = parciaisFornecedor.reduce(
                  (acc, pp) => acc + pp.valor,
                  0
                );
                const faltaFornecedor = Math.max(0, d.valor_total - totalParcialFornecedor);
                const pctRecebido =
                  totalDespesaCents > 0
                    ? Math.min(100, Math.round((valorRecebidoCents / totalDespesaCents) * 100))
                    : 0;
                return (
                  <article
                    key={d.id}
                    className={`rounded-2xl bg-[#0c131f] border overflow-hidden ${
                      ehPendente ? 'border-amber-500/40' : 'border-slate-800/80'
                    }`}
                  >
                    <div
                      onClick={() => setExpandidaId(aberta ? null : d.id)}
                      className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-sm text-white truncate">
                            {d.estabelecimento}
                          </h3>
                          {ehPendente && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-semibold text-amber-300 shrink-0">
                              <Clock className="w-2.5 h-2.5" /> Pendente
                            </span>
                          )}
                          {ehPendente && totalParcialFornecedor > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-semibold text-emerald-300 shrink-0 font-mono tabular-nums">
                              Pago parcial: {formatarBRL(totalParcialFornecedor)} · Falta {formatarBRL(faltaFornecedor)}
                            </span>
                          )}
                          {ehPendente && qtdPagosParcial > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-500/15 border border-teal-500/30 text-[9px] font-semibold text-teal-300 shrink-0 font-mono tabular-nums">
                              {qtdPagosParcial}/{totalParticipantesCota} pagaram
                            </span>
                          )}
                          {d.origem === 'cupom_ia' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-semibold text-emerald-300 shrink-0">
                              Cupom
                            </span>
                          )}
                          {anexosDespesa.length > 0 && (
                            <span
                              title="Possui comprovante(s) anexado(s)"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-semibold text-cyan-300 shrink-0"
                            >
                              {anexosDespesa.length > 1 ? (
                                <>
                                  <ImageIcon className="w-2.5 h-2.5" /> {anexosDespesa.length} anexos
                                </>
                              ) : isPdfDataUrl(anexosDespesa[0].data_url) ? (
                                <>
                                  <FileText className="w-2.5 h-2.5" /> PDF
                                </>
                              ) : (
                                <>
                                  <ImageIcon className="w-2.5 h-2.5" /> Foto
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatarDataBR(d.data_despesa)} ·{' '}
                          {ehPendente ? (
                            pagador ? (
                              <>
                                Resp.: <span className="text-amber-200 font-medium">{pagador}</span>
                              </>
                            ) : (
                              <span className="text-amber-300 font-medium">Pagador a definir</span>
                            )
                          ) : (
                            <>
                              Pago por{' '}
                              <span className="text-slate-200 font-medium">
                                {pagador || 'Desconhecido'}
                              </span>
                            </>
                          )}{' '}
                          · {d.forma_pagamento} · {d.itens.length} item(ns)
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono font-bold text-sm tabular-nums ${
                            ehPendente ? 'text-amber-200' : 'text-white'
                          }`}
                        >
                          {formatarBRL(d.valor_total)}
                        </span>
                        {aberta ? (
                          <ChevronUp className="w-4 h-4 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-500" />
                        )}
                      </div>
                    </div>

                    {aberta && (
                      <div className="border-t border-slate-800/80 bg-slate-950/50 p-3.5 space-y-2.5">
                        {d.itens.map((item) => {
                          const cor = obterCorCategoria(item.categoria);
                          const ehParcial = item.participantes_ids.length < participantes.length;
                          return (
                            <div
                              key={item.id}
                              className="flex items-start justify-between gap-2 text-xs pb-2 border-b border-slate-800/50 last:border-b-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="text-slate-100 font-medium truncate">
                                  {item.descricao}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                                  <span
                                    className="px-1.5 py-0.5 rounded-full font-medium"
                                    style={{
                                      backgroundColor: `${cor}22`,
                                      color: cor,
                                    }}
                                  >
                                    {item.categoria}
                                  </span>
                                  <span className="text-slate-500 font-mono">
                                    {item.quantidade} {item.unidade}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-0.5 ${
                                      ehParcial ? 'text-amber-300' : 'text-slate-500'
                                    }`}
                                  >
                                    <Users className="w-2.5 h-2.5" />
                                    {ehParcial
                                      ? item.participantes_ids
                                          .map((id) => mapaNome.get(id) ?? '?')
                                          .join(', ')
                                      : 'Todos'}
                                  </span>
                                </div>
                              </div>
                              <span
                                className={`font-mono font-semibold tabular-nums shrink-0 ${
                                  item.valor_total < 0 ? 'text-rose-400' : 'text-slate-200'
                                }`}
                              >
                                {formatarBRL(item.valor_total)}
                              </span>
                            </div>
                          );
                        })}

                        {parciaisFornecedor.length > 0 && (
                          <div className="mt-2 pt-3 border-t border-slate-800/80 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-emerald-300">
                                Pagamentos parciais ao fornecedor ({parciaisFornecedor.length})
                              </span>
                              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                                Pago: {formatarBRL(totalParcialFornecedor)}
                                {ehPendente ? ` · Falta: ${formatarBRL(faltaFornecedor)}` : ''}
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {parciaisFornecedor.map((pp, idx) => (
                                <div
                                  key={pp.id}
                                  className="rounded-xl bg-emerald-950/20 border border-emerald-500/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-mono font-semibold text-emerald-200 tabular-nums">
                                      {formatarBRL(pp.valor)}
                                    </span>
                                    <span className="ml-2 text-slate-300">
                                      pago por{' '}
                                      <strong className="text-white">
                                        {mapaNome.get(pp.pagador_id) ?? '?'}
                                      </strong>
                                    </span>
                                    <span className="block text-[10px] text-slate-400">
                                      {formatarDataBR(pp.data)} · {pp.forma_pagamento}
                                      {pp.observacoes ? ` · ${pp.observacoes}` : ''}
                                    </span>
                                  </div>
                                  {(pp.anexos ?? []).length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {(pp.anexos ?? []).map((anexo, aIdx) => (
                                        <button
                                          key={anexo.id}
                                          type="button"
                                          onClick={() =>
                                            setFotoModal({
                                              src: anexo.data_url,
                                              titulo: `${d.estabelecimento} — Pagamento parcial #${idx + 1} (${labelTipoAnexo(anexo.tipo)}${(pp.anexos ?? []).length > 1 ? ` ${aIdx + 1}` : ''})`,
                                              nomeArquivo: anexo.nome,
                                            })
                                          }
                                          className="px-2 py-1 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-700/40 text-cyan-200 text-[10px] font-medium inline-flex items-center gap-1"
                                        >
                                          <Paperclip className="w-2.5 h-2.5" /> Comprovante
                                          {(pp.anexos ?? []).length > 1 ? ` ${aIdx + 1}` : ''}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {ehPendente && totalParticipantesCota > 0 && (() => {
                          const listaPagamentosAberta = Boolean(pagamentosAbertos[d.id]);
                          return (
                          <div className="mt-2 pt-3 border-t border-slate-800/80 space-y-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPagamentosAbertos((prev) => ({
                                  ...prev,
                                  [d.id]: !prev[d.id],
                                }))
                              }
                              aria-expanded={listaPagamentosAberta}
                              className="w-full flex items-center justify-between gap-2 text-xs hover:bg-slate-900/60 -mx-1 px-1 py-1 rounded-lg transition-colors"
                            >
                              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300">
                                <Wallet className="w-3.5 h-3.5" />
                                Quem já pagou ({qtdPagosParcial}/{totalParticipantesCota})
                              </span>
                              <span className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
                                <span>
                                  {formatarBRL(deCentavos(valorRecebidoCents))} /{' '}
                                  {formatarBRL(deCentavos(totalDespesaCents))}
                                </span>
                                {listaPagamentosAberta ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                                )}
                              </span>
                            </button>

                            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-teal-400 transition-all"
                                style={{ width: `${pctRecebido}%` }}
                              />
                            </div>

                            {listaPagamentosAberta && (
                              <>
                                <p className="text-[10px] text-slate-400">
                                  Cada pagamento marcado gera automaticamente um adiantamento
                                  vinculado a esta despesa para não cobrar em dobro no acerto final.
                                </p>

                                <div className="space-y-1.5">
                              {Array.from(cotasDespesa.entries()).map(([pid, cents]) => {
                                const nomePessoa = mapaNome.get(pid) ?? '?';
                                const valorCota = deCentavos(cents);
                                const adExistente = pagamentosVinculados.find(
                                  (a) => a.origem_id === pid
                                );
                                const ppDiretoExistente = parciaisDiretosFornecedor.find(
                                  (pp) => pp.quitando_participante_id === pid
                                );
                                const quitadoLinha = Boolean(adExistente || ppDiretoExistente);
                                const chaveDestino = `${d.id}-${pid}`;
                                const destinoSelecionado =
                                  destinoEscolhido[chaveDestino] ||
                                  d.pagador_id ||
                                  participantes[0]?.id ||
                                  '';

                                return (
                                  <div
                                    key={pid}
                                    className={`rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                                      quitadoLinha
                                        ? 'bg-teal-950/25 border-teal-500/30'
                                        : 'bg-slate-900/70 border-slate-800'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <span className="font-medium text-white">{nomePessoa}</span>
                                      <span className="ml-2 font-mono text-[11px] text-slate-300 tabular-nums">
                                        {formatarBRL(valorCota)}
                                      </span>
                                      {adExistente && (
                                        <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] text-teal-300 font-semibold">
                                          <Check className="w-3 h-3" /> Pago p/{' '}
                                          {mapaNome.get(adExistente.destino_id) ?? '?'}
                                        </span>
                                      )}
                                      {adExistente &&
                                        Math.abs(adExistente.valor - valorCota) > 0.009 && (
                                          <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[9px] font-mono font-semibold text-amber-300 tabular-nums">
                                            Pago: {formatarBRL(adExistente.valor)}
                                            {adExistente.valor < valorCota
                                              ? ` · Falta ${formatarBRL(valorCota - adExistente.valor)}`
                                              : ''}
                                          </span>
                                        )}
                                      {!adExistente && ppDiretoExistente && (
                                        <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] text-emerald-300 font-semibold">
                                          <Check className="w-3 h-3" /> Pago direto ao fornecedor
                                        </span>
                                      )}
                                      {!adExistente &&
                                        ppDiretoExistente &&
                                        Math.abs(ppDiretoExistente.valor - valorCota) > 0.009 && (
                                          <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[9px] font-mono font-semibold text-amber-300 tabular-nums">
                                            Pago: {formatarBRL(ppDiretoExistente.valor)}
                                            {ppDiretoExistente.valor < valorCota
                                              ? ` · Falta ${formatarBRL(valorCota - ppDiretoExistente.valor)}`
                                              : ''}
                                          </span>
                                        )}
                                      {adExistente &&
                                        obterAnexosAdiantamento(adExistente).length > 0 && (
                                          <span className="ml-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-semibold text-cyan-300">
                                            <Paperclip className="w-2.5 h-2.5" />{' '}
                                            {obterAnexosAdiantamento(adExistente).length}
                                          </span>
                                        )}
                                      {!adExistente &&
                                        ppDiretoExistente &&
                                        (ppDiretoExistente.anexos ?? []).length > 0 && (
                                          <span className="ml-2 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[9px] font-semibold text-cyan-300">
                                            <Paperclip className="w-2.5 h-2.5" />{' '}
                                            {(ppDiretoExistente.anexos ?? []).length}
                                          </span>
                                        )}
                                    </div>

                                    {!encerrado && (
                                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        {adExistente ? (
                                          <>
                                            {onSalvarAdiantamento &&
                                              Math.abs(adExistente.valor - valorCota) > 0.009 && (
                                                <button
                                                  type="button"
                                                  onClick={async () => {
                                                    await onSalvarAdiantamento({
                                                      ...adExistente,
                                                      valor: valorCota,
                                                    });
                                                  }}
                                                  aria-label={`Atualizar valor pago de ${nomePessoa}`}
                                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold font-mono tabular-nums"
                                                >
                                                  Atualizar p/ {formatarBRL(valorCota)}
                                                </button>
                                              )}
                                            {onSalvarAdiantamento && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setValorParcialModal({
                                                    tipo: 'adiantamento',
                                                    despesa: d,
                                                    nomePessoa,
                                                    cota: valorCota,
                                                    valor: adExistente.valor,
                                                    adiantamento: adExistente,
                                                  })
                                                }
                                                aria-label={`Editar valor pago de ${nomePessoa}`}
                                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1"
                                              >
                                                <Pencil className="w-3 h-3" /> Valor
                                              </button>
                                            )}
                                            {onSalvarAdiantamento && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAnexoParcialModal({
                                                    adiantamento: adExistente,
                                                    despesaNome: d.estabelecimento,
                                                    nomePessoa,
                                                    anexos: obterAnexosAdiantamento(adExistente),
                                                  })
                                                }
                                                aria-label={`Anexar comprovante de ${nomePessoa}`}
                                                className="px-2.5 py-1 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-700/40 text-cyan-200 text-[11px] font-medium inline-flex items-center gap-1"
                                              >
                                                <Paperclip className="w-3 h-3" />
                                                {obterAnexosAdiantamento(adExistente).length > 0
                                                  ? `Comprovante (${obterAnexosAdiantamento(adExistente).length})`
                                                  : 'Comprovante'}
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                const qtdAnexos =
                                                  obterAnexosAdiantamento(adExistente).length;
                                                if (
                                                  qtdAnexos > 0 &&
                                                  !window.confirm(
                                                    `O pagamento de ${nomePessoa} possui ${qtdAnexos} comprovante(s) anexado(s) que também será(ão) excluído(s) do sistema.\n\nDeseja desfazer mesmo assim?`
                                                  )
                                                ) {
                                                  return;
                                                }
                                                await onTogglePagamentoParcial(
                                                  d,
                                                  pid,
                                                  valorCota,
                                                  adExistente.destino_id,
                                                  true,
                                                  adExistente
                                                );
                                              }}
                                              aria-label={`Desfazer pagamento de ${nomePessoa}`}
                                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-700/50 text-slate-300 hover:text-rose-300 text-[11px] font-medium"
                                            >
                                              Desfazer
                                            </button>
                                          </>
                                        ) : ppDiretoExistente ? (
                                          <>
                                            {onSalvarDespesa &&
                                              Math.abs(ppDiretoExistente.valor - valorCota) >
                                                0.009 && (
                                                <button
                                                  type="button"
                                                  onClick={async () => {
                                                    const atualizados = (
                                                      d.pagamentos_parciais ?? []
                                                    ).map((pp) =>
                                                      pp.id === ppDiretoExistente.id
                                                        ? { ...pp, valor: valorCota }
                                                        : pp
                                                    );
                                                    await onSalvarDespesa({
                                                      ...d,
                                                      pagamentos_parciais: atualizados,
                                                      updated_at: new Date().toISOString(),
                                                    });
                                                  }}
                                                  aria-label={`Atualizar valor pago de ${nomePessoa}`}
                                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-semibold font-mono tabular-nums"
                                                >
                                                  Atualizar p/ {formatarBRL(valorCota)}
                                                </button>
                                              )}
                                            {onSalvarDespesa && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setValorParcialModal({
                                                    tipo: 'direto',
                                                    despesa: d,
                                                    nomePessoa,
                                                    cota: valorCota,
                                                    valor: ppDiretoExistente.valor,
                                                    pagamento: ppDiretoExistente,
                                                  })
                                                }
                                                aria-label={`Editar valor pago de ${nomePessoa}`}
                                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-medium inline-flex items-center gap-1"
                                              >
                                                <Pencil className="w-3 h-3" /> Valor
                                              </button>
                                            )}
                                            {onSalvarDespesa && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setAnexoDiretoModal({
                                                    despesa: d,
                                                    pagamento: ppDiretoExistente,
                                                    nomePessoa,
                                                    anexos: ppDiretoExistente.anexos ?? [],
                                                  })
                                                }
                                                aria-label={`Anexar comprovante de ${nomePessoa}`}
                                                className="px-2.5 py-1 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-700/40 text-cyan-200 text-[11px] font-medium inline-flex items-center gap-1"
                                              >
                                                <Paperclip className="w-3 h-3" />
                                                {(ppDiretoExistente.anexos ?? []).length > 0
                                                  ? `Comprovante (${(ppDiretoExistente.anexos ?? []).length})`
                                                  : 'Comprovante'}
                                              </button>
                                            )}
                                            {onSalvarDespesa && (
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  const qtdAnexos = (ppDiretoExistente.anexos ?? []).length;
                                                  if (
                                                    qtdAnexos > 0 &&
                                                    !window.confirm(
                                                      `O pagamento direto de ${nomePessoa} ao fornecedor possui ${qtdAnexos} comprovante(s) anexado(s) que também será(ão) excluído(s) do sistema.\n\nDeseja desfazer mesmo assim?`
                                                    )
                                                  ) {
                                                    return;
                                                  }
                                                  const restantes = (d.pagamentos_parciais ?? []).filter(
                                                    (pp) => pp.id !== ppDiretoExistente.id
                                                  );
                                                  await onSalvarDespesa({
                                                    ...d,
                                                    pagamentos_parciais:
                                                      restantes.length > 0 ? restantes : undefined,
                                                    updated_at: new Date().toISOString(),
                                                  });
                                                }}
                                                aria-label={`Desfazer pagamento de ${nomePessoa}`}
                                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-700/50 text-slate-300 hover:text-rose-300 text-[11px] font-medium"
                                              >
                                                Desfazer
                                              </button>
                                            )}
                                          </>
                                        ) : (
                                          <>
                                            <select
                                              value={destinoSelecionado}
                                              onChange={(e) =>
                                                setDestinoEscolhido((prev) => ({
                                                  ...prev,
                                                  [chaveDestino]: e.target.value,
                                                }))
                                              }
                                              aria-label={`Quem recebeu o pagamento de ${nomePessoa}`}
                                              className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-slate-200"
                                            >
                                              {d.pagador_id ? (
                                                <option value={d.pagador_id}>
                                                  p/ {mapaNome.get(d.pagador_id) ?? 'Responsável'}
                                                </option>
                                              ) : (
                                                participantes.map((p) => (
                                                  <option key={p.id} value={p.id}>
                                                    p/ {p.nome}
                                                  </option>
                                                ))
                                              )}
                                              {onSalvarDespesa && (
                                                <option value="__fornecedor__">
                                                  Direto ao fornecedor
                                                </option>
                                              )}
                                            </select>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                if (
                                                  destinoSelecionado === '__fornecedor__' &&
                                                  onSalvarDespesa
                                                ) {
                                                  const novoPagamento: PagamentoParcialDespesa = {
                                                    id: gerarId(),
                                                    pagador_id: pid,
                                                    valor: valorCota,
                                                    data: obterDataLocalHoje(),
                                                    forma_pagamento: 'PIX',
                                                    observacoes: `Cota de ${nomePessoa} paga direto ao fornecedor`,
                                                    quitando_participante_id: pid,
                                                    created_at: new Date().toISOString(),
                                                  };
                                                  await onSalvarDespesa({
                                                    ...d,
                                                    pagamentos_parciais: [
                                                      ...(d.pagamentos_parciais ?? []),
                                                      novoPagamento,
                                                    ],
                                                    updated_at: new Date().toISOString(),
                                                  });
                                                  return;
                                                }
                                                await onTogglePagamentoParcial(
                                                  d,
                                                  pid,
                                                  valorCota,
                                                  destinoSelecionado,
                                                  false
                                                );
                                              }}
                                              aria-label={`Registrar pagamento de ${nomePessoa}`}
                                              className="px-2.5 py-1 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 border border-teal-500/40 text-teal-200 text-[11px] font-semibold"
                                            >
                                              Já pagou
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                                </div>
                              </>
                            )}
                          </div>
                          );
                        })()}

                        <div className="pt-2 flex flex-wrap justify-end gap-2">
                          {anexosDespesa.map((anexo, idx) => (
                            <button
                              key={anexo.id}
                              type="button"
                              onClick={() =>
                                setFotoModal({
                                  src: anexo.data_url,
                                  titulo: `${d.estabelecimento} — ${labelTipoAnexo(anexo.tipo)}${
                                    anexosDespesa.length > 1 ? ` (${idx + 1}/${anexosDespesa.length})` : ''
                                  }`,
                                  nomeArquivo: anexo.nome,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-700/40 text-cyan-200 text-xs font-medium flex items-center gap-1"
                            >
                              {isPdfDataUrl(anexo.data_url) ? (
                                <FileText className="w-3.5 h-3.5" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5" />
                              )}{' '}
                              {labelTipoAnexo(anexo.tipo)}
                              {anexosDespesa.length > 1 ? ` ${idx + 1}` : ''}
                            </button>
                          ))}
                          {!encerrado && (
                            <>
                              {ehPendente && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!d.pagador_id) {
                                      onEditarDespesa({ ...d, status: 'paga' });
                                      return;
                                    }
                                    if (pagamentosVinculados.length > 0) {
                                      const totalParciais = pagamentosVinculados.reduce(
                                        (acc, a) => acc + a.valor,
                                        0
                                      );
                                      setConfirmarPaga({
                                        despesa: d,
                                        qtdParciais: pagamentosVinculados.length,
                                        totalParciais,
                                      });
                                      return;
                                    }
                                    await onMarcarDespesaPaga(d, false);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Marcar como paga
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditarDespesa(d)}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1"
                              >
                                <Pencil className="w-3.5 h-3.5" /> Editar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (window.confirm(`Excluir a despesa "${d.estabelecimento}"?`)) {
                                    await onExcluirDespesa(d.id);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/40 text-rose-300 text-xs font-medium flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Excluir
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {confirmarPaga && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmarPaga(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-confirmar-paga-titulo"
            className="w-full max-w-md rounded-2xl bg-[#0c131f] border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3
                id="modal-confirmar-paga-titulo"
                className="text-base font-bold text-white"
              >
                Marcar &ldquo;{confirmarPaga.despesa.estabelecimento}&rdquo; como paga
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Esta despesa possui{' '}
                <strong className="text-amber-300">
                  {confirmarPaga.qtdParciais} pagamento(s) parcial(is)
                </strong>{' '}
                registrado(s) (total de{' '}
                <strong className="font-mono text-white">
                  {formatarBRL(confirmarPaga.totalParciais)}
                </strong>
                ). Como ela foi quitada?
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={async () => {
                  const target = confirmarPaga.despesa;
                  setConfirmarPaga(null);
                  await onMarcarDespesaPaga(target, true);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-100 text-xs transition-colors"
              >
                <span className="block font-bold">
                  Paga com dinheiro do caixa (remover parciais)
                </span>
                <span className="block text-[11px] text-emerald-200/80 mt-0.5">
                  Remove os {confirmarPaga.qtdParciais} registro(s) extras e mantém apenas os adiantamentos gerais (ex.: R$ 600,00).
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const target = confirmarPaga.despesa;
                  setConfirmarPaga(null);
                  await onMarcarDespesaPaga(target, false);
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs transition-colors"
              >
                <span className="block font-bold">
                  Manter pagamentos parciais (pagos por fora)
                </span>
                <span className="block text-[11px] text-slate-400 mt-0.5">
                  Use se as pessoas realmente enviaram esse valor separado dos adiantamentos gerais.
                </span>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setConfirmarPaga(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {anexoParcialModal && onSalvarAdiantamento && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !salvandoAnexoParcial && setAnexoParcialModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-anexo-parcial-titulo"
            className="w-full max-w-md rounded-2xl bg-[#0c131f] border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3
                id="modal-anexo-parcial-titulo"
                className="text-base font-bold text-white"
              >
                Comprovante — {anexoParcialModal.nomePessoa}
              </h3>
              <p className="text-xs text-slate-400">
                {anexoParcialModal.despesaNome} ·{' '}
                <span className="font-mono text-teal-300">
                  {formatarBRL(anexoParcialModal.adiantamento.valor)}
                </span>{' '}
                (pago p/ {mapaNome.get(anexoParcialModal.adiantamento.destino_id) ?? '?'})
              </p>
            </div>

            <AnexosEditor
              anexos={anexoParcialModal.anexos}
              onChange={(novos) =>
                setAnexoParcialModal((prev) => (prev ? { ...prev, anexos: novos } : null))
              }
              tituloObjeto={`${anexoParcialModal.despesaNome} — ${anexoParcialModal.nomePessoa}`}
              tipoPadrao="comprovante_pix"
              label="Comprovante do PIX / pagamento individual (imagem ou PDF)"
              corDestaque="teal"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={salvandoAnexoParcial}
                onClick={() => setAnexoParcialModal(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvandoAnexoParcial}
                onClick={async () => {
                  const { adiantamento, anexos } = anexoParcialModal;
                  setSalvandoAnexoParcial(true);
                  try {
                    await onSalvarAdiantamento({
                      ...adiantamento,
                      anexos: anexos.length > 0 ? anexos : undefined,
                      comprovante: undefined,
                      comprovante_nome: undefined,
                    });
                    setAnexoParcialModal(null);
                  } finally {
                    setSalvandoAnexoParcial(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {salvandoAnexoParcial ? 'Salvando...' : 'Salvar comprovante'}
              </button>
            </div>
          </div>
        </div>
      )}

      {anexoDiretoModal && onSalvarDespesa && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !salvandoAnexoParcial && setAnexoDiretoModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-anexo-direto-titulo"
            className="w-full max-w-md rounded-2xl bg-[#0c131f] border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3
                id="modal-anexo-direto-titulo"
                className="text-base font-bold text-white"
              >
                Comprovante — {anexoDiretoModal.nomePessoa}
              </h3>
              <p className="text-xs text-slate-400">
                {anexoDiretoModal.despesa.estabelecimento} ·{' '}
                <span className="font-mono text-emerald-300">
                  {formatarBRL(anexoDiretoModal.pagamento.valor)}
                </span>{' '}
                (pago direto ao fornecedor)
              </p>
            </div>

            <AnexosEditor
              anexos={anexoDiretoModal.anexos}
              onChange={(novos) =>
                setAnexoDiretoModal((prev) => (prev ? { ...prev, anexos: novos } : null))
              }
              tituloObjeto={`${anexoDiretoModal.despesa.estabelecimento} — ${anexoDiretoModal.nomePessoa} (fornecedor)`}
              tipoPadrao="comprovante_pix"
              label="Comprovante do PIX pago direto ao fornecedor (imagem ou PDF)"
              corDestaque="teal"
            />

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={salvandoAnexoParcial}
                onClick={() => setAnexoDiretoModal(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvandoAnexoParcial}
                onClick={async () => {
                  const { despesa, pagamento, anexos } = anexoDiretoModal;
                  setSalvandoAnexoParcial(true);
                  try {
                    const atualizados = (despesa.pagamentos_parciais ?? []).map((pp) =>
                      pp.id === pagamento.id
                        ? { ...pp, anexos: anexos.length > 0 ? anexos : undefined }
                        : pp
                    );
                    await onSalvarDespesa({
                      ...despesa,
                      pagamentos_parciais: atualizados,
                      updated_at: new Date().toISOString(),
                    });
                    setAnexoDiretoModal(null);
                  } finally {
                    setSalvandoAnexoParcial(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {salvandoAnexoParcial ? 'Salvando...' : 'Salvar comprovante'}
              </button>
            </div>
          </div>
        </div>
      )}

      {valorParcialModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !salvandoAnexoParcial && setValorParcialModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-valor-parcial-titulo"
            className="w-full max-w-sm rounded-2xl bg-[#0c131f] border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3
                id="modal-valor-parcial-titulo"
                className="text-base font-bold text-white"
              >
                Valor pago — {valorParcialModal.nomePessoa}
              </h3>
              <p className="text-xs text-slate-400">
                {valorParcialModal.despesa.estabelecimento} · Cota:{' '}
                <span className="font-mono text-white">
                  {formatarBRL(valorParcialModal.cota)}
                </span>
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">
                Valor efetivamente pago
              </label>
              <CurrencyInput
                value={valorParcialModal.valor}
                onChange={(v) =>
                  setValorParcialModal((prev) => (prev ? { ...prev, valor: v } : null))
                }
                className="text-sm py-2.5"
              />
              {valorParcialModal.valor > 0 &&
                valorParcialModal.valor < valorParcialModal.cota && (
                  <p className="text-[11px] font-mono text-amber-300">
                    Faltará pagar:{' '}
                    {formatarBRL(valorParcialModal.cota - valorParcialModal.valor)}
                  </p>
                )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  setValorParcialModal((prev) =>
                    prev ? { ...prev, valor: prev.cota } : null
                  )
                }
                className="text-[11px] text-cyan-300 hover:underline font-mono"
              >
                Usar cota total ({formatarBRL(valorParcialModal.cota)})
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={salvandoAnexoParcial}
                  onClick={() => setValorParcialModal(null)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={salvandoAnexoParcial || valorParcialModal.valor <= 0}
                  onClick={async () => {
                    const modal = valorParcialModal;
                    setSalvandoAnexoParcial(true);
                    try {
                      if (
                        modal.tipo === 'adiantamento' &&
                        modal.adiantamento &&
                        onSalvarAdiantamento
                      ) {
                        await onSalvarAdiantamento({
                          ...modal.adiantamento,
                          valor: modal.valor,
                        });
                      } else if (
                        modal.tipo === 'direto' &&
                        modal.pagamento &&
                        onSalvarDespesa
                      ) {
                        const atualizados = (modal.despesa.pagamentos_parciais ?? []).map(
                          (pp) =>
                            pp.id === modal.pagamento!.id
                              ? { ...pp, valor: modal.valor }
                              : pp
                        );
                        await onSalvarDespesa({
                          ...modal.despesa,
                          pagamentos_parciais: atualizados,
                          updated_at: new Date().toISOString(),
                        });
                      }
                      setValorParcialModal(null);
                    } finally {
                      setSalvandoAnexoParcial(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {salvandoAnexoParcial ? 'Salvando...' : 'Salvar valor'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {fotoModal && (
        <ComprovanteViewerModal
          src={fotoModal.src}
          titulo={fotoModal.titulo}
          nomeArquivo={fotoModal.nomeArquivo}
          onFechar={() => setFotoModal(null)}
        />
      )}
    </div>
  );
}
