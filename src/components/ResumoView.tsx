import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Copy,
  FileJson,
  FileSpreadsheet,
  FileText,
  Lock,
  Share2,
  Unlock,
  Users,
} from 'lucide-react';
import type { Adiantamento, Despesa, Evento, Participante, ResumoEvento } from '../types';
import { formatarPeriodoEvento } from '../lib/date';
import {
  exportarEventoCsv,
  exportarEventoJson,
  exportarEventoXlsx,
  gerarTextoWhatsApp,
} from '../lib/exporters';
import { formatarBRL } from '../lib/money';

interface ResumoViewProps {
  evento: Evento;
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
  resumo: ResumoEvento;
  onToggleStatus: () => Promise<void>;
  onIrParaPessoas: () => void;
  onIrParaDespesas: () => void;
}

export function ResumoView({
  evento,
  participantes,
  despesas,
  adiantamentos,
  resumo,
  onToggleStatus,
  onIrParaPessoas,
  onIrParaDespesas,
}: ResumoViewProps) {
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const encerrado = evento.status === 'encerrado';

  const marcarCopiado = (chave: string) => {
    setCopiadoKey(chave);
    setTimeout(() => setCopiadoKey((prev) => (prev === chave ? null : prev)), 2000);
  };

  const handleCompartilharWhatsApp = async () => {
    const texto = gerarTextoWhatsApp(evento, resumo, {
      incluirCategorias: true,
      incluirPix: true,
    });

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: evento.nome, text: texto });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fallback para área de transferência
      }
    }

    try {
      await navigator.clipboard.writeText(texto);
      marcarCopiado('whatsapp');
    } catch {
      window.prompt('Copie o resumo abaixo:', texto);
    }
  };

  const handleCopiarPix = async (chave: string, id: string) => {
    try {
      await navigator.clipboard.writeText(chave);
      marcarCopiado(id);
    } catch {
      window.prompt('Copie a chave Pix:', chave);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Card do Evento */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0e1726] via-[#0c131f] to-[#080d14] border border-slate-800/80 p-5 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                {formatarPeriodoEvento(evento.data_inicio, evento.data_fim)}
              </span>
              {encerrado && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300">
                  <Lock className="w-3 h-3" /> Somente leitura
                </span>
              )}
            </div>
            <p className="text-xs uppercase tracking-wider text-slate-400 mt-3">
              {resumo.total_pendente_centavos > 0
                ? 'Total Pago do Evento'
                : 'Total do Evento'}
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white mt-0.5 tracking-tight">
              {formatarBRL(resumo.total)}
            </p>
            {resumo.total_pendente_centavos > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono tabular-nums">
                  Pendente: {formatarBRL(resumo.total_pendente)}
                </span>
                <span className="text-slate-400 font-mono tabular-nums">
                  Previsto: <strong className="text-slate-200">{formatarBRL(resumo.total_previsto)}</strong>
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleStatus}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
              encerrado
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {encerrado ? (
              <>
                <Unlock className="w-3.5 h-3.5" /> Reabrir
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" /> Encerrar
              </>
            )}
          </button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-800/80 grid grid-cols-3 gap-2 text-xs">
          <div>
            <p className="text-[10px] text-slate-500 uppercase">Pessoas</p>
            <p className="font-mono font-semibold text-slate-200 tabular-nums">
              {participantes.length}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 uppercase">Média/pessoa</p>
            <p className="font-mono font-semibold text-cyan-300 tabular-nums">
              {formatarBRL(resumo.media_por_pessoa)}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-500 uppercase">Adiantado</p>
            <p className="font-mono font-semibold text-slate-300 tabular-nums">
              {formatarBRL(resumo.total_adiantamentos)}
            </p>
          </div>
        </div>
      </section>

      {/* Onboarding rápido se faltar pessoas ou despesas */}
      {participantes.length === 0 && (
        <div className="rounded-2xl border border-dashed border-cyan-500/40 bg-cyan-500/5 p-5 text-center space-y-2">
          <Users className="w-7 h-7 text-cyan-400 mx-auto" />
          <h3 className="text-sm font-bold text-white">Comece cadastrando as pessoas</h3>
          <p className="text-xs text-slate-400">
            Adicione os participantes do evento (e quem será o caixa, se houver) para lançar despesas e adiantamentos.
          </p>
          <button
            type="button"
            onClick={onIrParaPessoas}
            className="mt-1 px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-semibold"
          >
            Cadastrar pessoas
          </button>
        </div>
      )}

      {participantes.length > 0 && despesas.length === 0 && (
        <div className="rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/5 p-5 text-center space-y-2">
          <h3 className="text-sm font-bold text-white">Nenhuma despesa lançada ainda</h3>
          <p className="text-xs text-slate-400">
            Registre uma despesa avulsa ou toque no botão central <strong>Cupom</strong> para ler uma nota fiscal com IA.
          </p>
          <button
            type="button"
            onClick={onIrParaDespesas}
            className="mt-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
          >
            Ir para Despesas
          </button>
        </div>
      )}

      {/* Ações de Fechamento & Compartilhamento */}
      {participantes.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleCompartilharWhatsApp}
            className="py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            {copiadoKey === 'whatsapp' ? (
              <>
                <Check className="w-4 h-4" /> Copiado!
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" /> WhatsApp
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              exportarEventoXlsx(evento, participantes, despesas, adiantamentos, resumo)
            }
            className="py-2.5 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-400" /> Excel
          </button>

          <button
            type="button"
            onClick={() => exportarEventoCsv(evento, participantes, despesas)}
            className="py-2.5 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FileText className="w-4 h-4 text-sky-400" /> CSV
          </button>

          <button
            type="button"
            onClick={() => exportarEventoJson(evento, participantes, despesas, adiantamentos)}
            className="py-2.5 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FileJson className="w-4 h-4 text-cyan-400" /> JSON
          </button>
        </section>
      )}

      {/* Bento Grid: Acerto de Contas + Categorias */}
      {participantes.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Acerto Mínimo */}
          <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Acerto de Contas</h2>
              <span className="text-[11px] text-slate-400">
                {resumo.acerto_minimo.length} transferência(s)
              </span>
            </div>

            {resumo.acerto_minimo.length === 0 ? (
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                Tudo quitado! Nenhuma transferência pendente.
              </p>
            ) : (
              <div className="space-y-2">
                {resumo.acerto_minimo.map((t, idx) => {
                  const key = `${t.de.id}-${t.para.id}-${idx}`;
                  return (
                    <div
                      key={key}
                      className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-white flex-wrap">
                          <span className="text-rose-300">{t.de.nome}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="text-emerald-300">{t.para.nome}</span>
                        </div>
                        {t.para.chave_pix && (
                          <button
                            type="button"
                            onClick={() => handleCopiarPix(t.para.chave_pix!, key)}
                            className="mt-1 inline-flex items-center gap-1 text-[10px] text-cyan-400 hover:underline"
                          >
                            {copiadoKey === key ? (
                              <>
                                <Check className="w-3 h-3" /> Pix copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Pix: {t.para.chave_pix}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <span className="font-mono font-bold text-sm text-white tabular-nums shrink-0">
                        {formatarBRL(t.valor)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Gastos por Categoria */}
          <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Por Categoria</h2>
              <span className="text-[11px] text-slate-400">{resumo.total_itens} item(ns)</span>
            </div>

            {resumo.por_categoria.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Sem despesas categorizadas ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {resumo.por_categoria.map((cat) => (
                  <div key={cat.categoria} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-200 truncate">{cat.categoria}</span>
                      <span className="font-mono tabular-nums text-slate-300 shrink-0">
                        {formatarBRL(cat.valor)}{' '}
                        <span className="text-[10px] text-slate-500">{cat.porcentagem}%</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(0, cat.porcentagem))}%`,
                          backgroundColor: cat.cor,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Saldo Individual por Participante */}
      {participantes.length > 0 && (
        <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">Saldo por Participante</h2>
            {!resumo.invariante_ok && (
              <span className="text-[10px] text-rose-400 font-semibold">
                Atenção: diferença na soma dos saldos
              </span>
            )}
          </div>

          <div className="space-y-2">
            {resumo.por_participante.map((r) => {
              const positivo = r.saldo_centavos > 0;
              const negativo = r.saldo_centavos < 0;
              return (
                <div
                  key={r.participante.id}
                  className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-white truncate">
                      {r.participante.nome}
                    </p>
                    <p className="text-[11px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 font-mono tabular-nums">
                      <span>Cota: {formatarBRL(r.cota)}</span>
                      {r.cota_fixa_centavos > 0 && (
                        <span className="text-violet-300">
                          Cota fixa: {formatarBRL(r.cota_fixa)}
                        </span>
                      )}
                      {r.abatimento_cota_fixa_centavos < 0 && (
                        <span className="text-emerald-300">
                          Abat. fixa: {formatarBRL(r.abatimento_cota_fixa)}
                        </span>
                      )}
                      <span>Pagou: {formatarBRL(r.despesas_pagas)}</span>
                      {r.adiantamentos_enviados_centavos > 0 && (
                        <span>Adiantou: {formatarBRL(r.adiantamentos_enviados)}</span>
                      )}
                      {r.adiantamentos_recebidos_centavos > 0 && (
                        <span>Recebeu ad.: {formatarBRL(r.adiantamentos_recebidos)}</span>
                      )}
                      {r.cota_pendente_centavos > 0 && (
                        <span className="text-amber-300">
                          Previsto: {formatarBRL(r.cota_pendente)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <span
                      className={`inline-block font-mono font-bold text-sm tabular-nums ${
                        positivo
                          ? 'text-emerald-400'
                          : negativo
                          ? 'text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {positivo ? '+' : ''}
                      {formatarBRL(r.saldo)}
                    </span>
                    <p className="text-[10px] text-slate-500">
                      {positivo ? 'a receber' : negativo ? 'a pagar' : 'quitado'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
