import { useMemo, useState } from 'react';
import { CalendarDays, Plus, Trash2, X } from 'lucide-react';
import type { Participante } from '../types';
import { formatarBRL } from '../lib/money';

interface MatrizRefeicoesModalProps {
  participantes: Participante[];
  valorItem: number;
  pesosIniciais?: Record<string, number>;
  onAplicar: (pesos: Record<string, number>, participantesIds: string[]) => void;
  onFechar: () => void;
}

const DIAS_PADRAO = ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4'];

export function MatrizRefeicoesModal({
  participantes,
  valorItem,
  pesosIniciais,
  onAplicar,
  onFechar,
}: MatrizRefeicoesModalProps) {
  const [dias, setDias] = useState<string[]>(DIAS_PADRAO);
  const [novoDia, setNovoDia] = useState('');
  // matriz[participanteId][diaIdx] = quantidade (ex.: 0, 1, 2)
  const [matriz, setMatriz] = useState<Record<string, number[]>>(() => {
    const init: Record<string, number[]> = {};
    for (const p of participantes) {
      if (pesosIniciais && Object.hasOwn(pesosIniciais, p.id)) {
        const totalInicial = Math.max(0, Math.round(Number(pesosIniciais[p.id]) || 0));
        const base = Math.floor(totalInicial / DIAS_PADRAO.length);
        const resto = totalInicial % DIAS_PADRAO.length;
        init[p.id] = DIAS_PADRAO.map((_, idx) => base + (idx < resto ? 1 : 0));
      } else {
        init[p.id] = DIAS_PADRAO.map(() => 1);
      }
    }
    return init;
  });

  const adicionarDia = () => {
    const label = novoDia.trim() || `Dia ${dias.length + 1}`;
    setDias((prev) => [...prev, label]);
    setMatriz((prev) => {
      const next: Record<string, number[]> = {};
      for (const p of participantes) {
        next[p.id] = [...(prev[p.id] ?? dias.map(() => 0)), 1];
      }
      return next;
    });
    setNovoDia('');
  };

  const removerDia = (idx: number) => {
    if (dias.length <= 1) return;
    setDias((prev) => prev.filter((_, i) => i !== idx));
    setMatriz((prev) => {
      const next: Record<string, number[]> = {};
      for (const p of participantes) {
        next[p.id] = (prev[p.id] ?? []).filter((_, i) => i !== idx);
      }
      return next;
    });
  };

  const setValorCelula = (pid: string, diaIdx: number, val: number) => {
    const limpo = Math.max(0, Number.isFinite(val) ? val : 0);
    setMatriz((prev) => {
      const row = [...(prev[pid] ?? dias.map(() => 0))];
      row[diaIdx] = limpo;
      return { ...prev, [pid]: row };
    });
  };

  const totais = useMemo(() => {
    const porPessoa: Record<string, number> = {};
    const porDia = dias.map(() => 0);
    let geral = 0;

    for (const p of participantes) {
      const row = matriz[p.id] ?? [];
      let somaPessoa = 0;
      dias.forEach((_, idx) => {
        const v = row[idx] ?? 0;
        somaPessoa += v;
        porDia[idx] += v;
      });
      porPessoa[p.id] = somaPessoa;
      geral += somaPessoa;
    }

    return { porPessoa, porDia, geral };
  }, [participantes, dias, matriz]);

  const valorPorCota = totais.geral > 0 ? valorItem / totais.geral : 0;

  const handleConfirmar = () => {
    const pesos: Record<string, number> = {};
    const ids: string[] = [];
    for (const p of participantes) {
      const total = totais.porPessoa[p.id] ?? 0;
      if (total > 0) {
        pesos[p.id] = total;
        ids.push(p.id);
      }
    }
    if (ids.length === 0) return;
    onAplicar(pesos, ids);
    onFechar();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#0c131f] border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-cyan-400" />
              Matriz de Refeições / Diárias
            </h3>
            <p className="text-[11px] text-slate-400">
              {totais.geral} cota(s) no total
              {valorItem > 0 && totais.geral > 0
                ? ` · ${formatarBRL(valorPorCota)} por cota`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar matriz"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-800/80 bg-slate-900/50 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={novoDia}
            onChange={(e) => setNovoDia(e.target.value)}
            placeholder="Novo dia (ex.: Qui, Sex, Sáb)"
            className="flex-1 min-w-[160px] rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={adicionarDia}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Dia
          </button>
        </div>

        <div className="flex-1 overflow-auto p-3">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2 px-2 text-left sticky left-0 bg-[#0c131f]">Pessoa</th>
                {dias.map((dia, idx) => (
                  <th key={`${dia}-${idx}`} className="py-2 px-1 text-center min-w-[64px]">
                    <div className="flex items-center justify-center gap-1">
                      <span>{dia}</span>
                      {dias.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerDia(idx)}
                          title={`Remover ${dia}`}
                          className="text-slate-600 hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="py-2 px-2 text-right">Total</th>
                <th className="py-2 px-2 text-right">Custo est.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {participantes.map((p) => {
                const totalPessoa = totais.porPessoa[p.id] ?? 0;
                return (
                  <tr key={p.id}>
                    <td className="py-1.5 px-2 font-medium text-white whitespace-nowrap sticky left-0 bg-[#0c131f]">
                      {p.nome}
                    </td>
                    {dias.map((_, idx) => {
                      const val = matriz[p.id]?.[idx] ?? 0;
                      return (
                        <td key={idx} className="py-1.5 px-1 text-center">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={val}
                            onChange={(e) =>
                              setValorCelula(p.id, idx, Number(e.target.value))
                            }
                            aria-label={`${p.nome} em ${dias[idx]}`}
                            className="w-12 rounded-md bg-slate-950 border border-slate-700 px-1 py-1 text-center font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                          />
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-cyan-300 tabular-nums">
                      {totalPessoa}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {formatarBRL(totalPessoa * valorPorCota)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-700 font-bold text-slate-200">
                <td className="py-2 px-2 sticky left-0 bg-[#0c131f]">TOTAL</td>
                {totais.porDia.map((soma, idx) => (
                  <td key={idx} className="py-2 px-1 text-center font-mono tabular-nums">
                    {soma}
                  </td>
                ))}
                <td className="py-2 px-2 text-right font-mono text-cyan-300 tabular-nums">
                  {totais.geral}
                </td>
                <td className="py-2 px-2 text-right font-mono tabular-nums">
                  {formatarBRL(valorItem)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-[#080d14]/80 flex justify-end gap-2">
          <button
            type="button"
            onClick={onFechar}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirmar}
            disabled={totais.geral <= 0}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-bold"
          >
            Aplicar cotas ({totais.geral})
          </button>
        </div>
      </div>
    </div>
  );
}
