import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Share2,
  ZoomIn,
} from 'lucide-react';
import type { Adiantamento, Despesa, Evento, Participante, ResumoEvento } from '../types';
import { formatarDataBR, formatarPeriodoEvento, obterDataLocalHoje } from '../lib/date';
import {
  exportarEventoCsv,
  exportarEventoXlsx,
  gerarTextoWhatsApp,
} from '../lib/exporters';
import {
  ehDataUrlComprovanteValida,
  isPdfDataUrl,
  labelTipoAnexo,
  obterAnexosAdiantamento,
  obterAnexosDespesa,
} from '../lib/image';
import { formatarBRL } from '../lib/money';
import { baixarRelatorioPdf } from '../lib/pdf-generator';
import { PdfPreviewImages } from './PdfPreviewImages';
import {
  agruparItensPorCategoria,
  gerarTextoWhatsAppPendentes,
  montarDetalheDespesasPendentes,
  montarRelatorioAdiantamentos,
  montarRelatorioPendentes,
  montarRelatorioPorPessoa,
} from '../lib/reports';
import { ComprovanteViewerModal } from './ComprovanteViewerModal';

type SubRelatorio = 'geral' | 'categorias' | 'pessoas' | 'adiantamentos' | 'pendentes' | 'comprovantes';

interface RelatoriosViewProps {
  evento: Evento;
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
  resumo: ResumoEvento;
}

const TITULOS_SUB: Record<SubRelatorio, string> = {
  geral: 'Relatório Geral do Evento',
  categorias: 'Gastos por Categoria e Item',
  pessoas: 'Detalhamento por Pessoa',
  adiantamentos: 'Relatório de Adiantamentos',
  pendentes: 'Despesas Pendentes',
  comprovantes: 'Auditoria de Comprovantes e Notas',
};

export function RelatoriosView({
  evento,
  participantes,
  despesas,
  adiantamentos,
  resumo,
}: RelatoriosViewProps) {
  const [subAtiva, setSubAtiva] = useState<SubRelatorio>('geral');
  const [filtroStatusCat, setFiltroStatusCat] = useState<'todas' | 'pagas' | 'pendentes'>('todas');
  const [filtroPessoaId, setFiltroPessoaId] = useState<string>('todas');
  const [copiado, setCopiado] = useState(false);
  const [fotoModal, setFotoModal] = useState<{
    src: string;
    titulo: string;
    nomeArquivo?: string;
  } | null>(null);
  const [incluirAnexosGeral, setIncluirAnexosGeral] = useState(true);
  const [incluirAnexosResponsavel, setIncluirAnexosResponsavel] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const dataEmissao = formatarDataBR(obterDataLocalHoje());
  const seloStatus =
    evento.status === 'encerrado'
      ? 'Fechamento definitivo'
      : resumo.total_pendente_centavos > 0
      ? 'Demonstrativo provisório'
      : 'Demonstrativo atualizado';

  const mapaNome = useMemo(
    () => new Map(participantes.map((p) => [p.id, p.nome])),
    [participantes]
  );

  const relCategorias = useMemo(
    () => agruparItensPorCategoria(despesas, participantes, { status: filtroStatusCat }),
    [despesas, participantes, filtroStatusCat]
  );

  const relAdiantamentos = useMemo(
    () => montarRelatorioAdiantamentos(participantes, adiantamentos, despesas),
    [participantes, adiantamentos, despesas]
  );

  const relPessoas = useMemo(
    () => montarRelatorioPorPessoa(participantes, despesas, adiantamentos, resumo),
    [participantes, despesas, adiantamentos, resumo]
  );

  const relPessoasFiltrado = useMemo(
    () =>
      filtroPessoaId === 'todas'
        ? relPessoas
        : relPessoas.filter((r) => r.resumo.participante.id === filtroPessoaId),
    [relPessoas, filtroPessoaId]
  );

  const relPendentes = useMemo(
    () => montarRelatorioPendentes(despesas),
    [despesas]
  );

  const detalhesPendentes = useMemo(
    () => montarDetalheDespesasPendentes(despesas, participantes, adiantamentos),
    [despesas, participantes, adiantamentos]
  );

  const anexosDespesas = useMemo(
    () =>
      despesas.flatMap((d) => {
        const lista = obterAnexosDespesa(d);
        const principais = lista.map((anexo, idx) => ({
          despesa: d,
          anexo,
          indice: idx + 1,
          totalNoObjeto: lista.length,
          origemLabel: undefined as string | undefined,
        }));
        // Inclui comprovantes de pagamentos parciais e diretos feitos ao fornecedor
        const parciais = (d.pagamentos_parciais ?? []).flatMap((pp) => {
          const ppLista = pp.anexos ?? [];
          const ppPagador = mapaNome.get(pp.pagador_id) ?? '?';
          const tag = pp.quitando_participante_id
            ? `Direto ao fornecedor (${ppPagador} · ${formatarBRL(pp.valor)})`
            : `Pgto. parcial ao fornecedor (${ppPagador} · ${formatarBRL(pp.valor)})`;
          return ppLista.map((anexo, idx) => ({
            despesa: d,
            anexo,
            indice: idx + 1,
            totalNoObjeto: ppLista.length,
            origemLabel: tag,
          }));
        });
        return [...principais, ...parciais];
      }),
    [despesas, mapaNome]
  );

  const anexosResponsavelCount = useMemo(
    () =>
      adiantamentos
        .filter((a) => Boolean(a.despesa_id))
        .reduce((acc, a) => acc + obterAnexosAdiantamento(a).length, 0),
    [adiantamentos]
  );

  // Comprovantes de pagamentos individuais feitos ao responsável (despesa_id preenchido)
  // entram somente quando o checkbox `incluirAnexosResponsavel` estiver marcado.
  const anexosAdiantamentos = useMemo(
    () =>
      adiantamentos
        .filter((a) => incluirAnexosResponsavel || !a.despesa_id)
        .flatMap((a) => {
          const lista = obterAnexosAdiantamento(a);
          return lista.map((anexo, idx) => ({
            adiantamento: a,
            anexo,
            indice: idx + 1,
            totalNoObjeto: lista.length,
          }));
        }),
    [adiantamentos, incluirAnexosResponsavel]
  );

  const totalComprovantes = anexosDespesas.length + anexosAdiantamentos.length;

  const handleCompartilhar = async () => {
    const texto =
      subAtiva === 'pendentes'
        ? gerarTextoWhatsAppPendentes(evento, participantes, relPendentes)
        : gerarTextoWhatsApp(evento, resumo, {
            incluirCategorias: true,
            incluirPix: true,
          });

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: `${evento.nome} - ${TITULOS_SUB[subAtiva]}`, text: texto });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fallback para clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt('Copie o resumo abaixo:', texto);
    }
  };

  const handleImprimirPdf = () => {
    window.print();
  };

  const handleBaixarPdf = async () => {
    if (gerandoPdf) return;
    setGerandoPdf(true);
    try {
      await baixarRelatorioPdf({
        tipo: subAtiva,
        evento,
        participantes,
        despesas,
        adiantamentos,
        resumo,
        filtroStatusCat,
        filtroPessoaId,
        incluirAnexos: subAtiva === 'geral' && incluirAnexosGeral,
        incluirAnexosResponsavel,
      });
    } catch (err) {
      window.alert(
        err instanceof Error
          ? `Não foi possível gerar o PDF: ${err.message}`
          : 'Não foi possível gerar o PDF.'
      );
    } finally {
      setGerandoPdf(false);
    }
  };

  const renderizarAnexosAuditoria = (mostrarTituloSecao = false) => {
    if (totalComprovantes === 0) {
      return (
        <div className="rounded-xl bg-[#0c131f] border border-slate-800 p-8 text-center text-xs text-slate-400 print:bg-white print:text-black">
          Nenhum comprovante (imagem ou PDF) foi arquivado ainda. Anexe cupons, várias fotos ou comprovantes PIX em <strong>Despesas</strong>, <strong>Cupom</strong> ou <strong>Adiantamentos</strong>.
        </div>
      );
    }

    return (
      <div className="space-y-5">
        {mostrarTituloSecao && (
          <div className="border-t border-slate-800 pt-4 print:border-black">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-black">
              Anexos e Comprovantes ({totalComprovantes})
            </h2>
          </div>
        )}

        {anexosDespesas.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 print:text-black">
              Anexos de Despesas ({anexosDespesas.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {anexosDespesas.map(({ despesa: d, anexo, indice, totalNoObjeto, origemLabel }) => {
                const pagador = d.pagador_id
                  ? mapaNome.get(d.pagador_id) ?? 'Desconhecido'
                  : 'A definir';
                const ehPdf = isPdfDataUrl(anexo.data_url);
                const rotuloAnexo = `${labelTipoAnexo(anexo.tipo)}${
                  totalNoObjeto > 1 ? ` (${indice}/${totalNoObjeto})` : ''
                }`;
                return (
                  <article
                    key={`${d.id}-${anexo.id}`}
                    className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300"
                  >
                    <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-start justify-between gap-2 print:bg-white print:border-slate-300">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 print:text-black">
                          {origemLabel ? origemLabel : `Despesa · ${rotuloAnexo}`}
                        </p>
                        <h4 className="text-xs font-bold text-white truncate print:text-black">
                          {d.estabelecimento}
                        </h4>
                        <p className="text-[10px] text-slate-400 mt-0.5 print:text-black">
                          {formatarDataBR(d.data_despesa)} ·{' '}
                          {d.status === 'pendente' ? 'Resp.' : 'Pago por'}: {pagador} ·{' '}
                          {d.status === 'pendente' ? 'Pendente' : 'Paga'}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-xs text-white tabular-nums shrink-0 print:text-black">
                        {formatarBRL(d.valor_total)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFotoModal({
                          src: anexo.data_url,
                          titulo: `Despesa: ${d.estabelecimento} — ${rotuloAnexo}`,
                          nomeArquivo: anexo.nome,
                        })
                      }
                      className="relative group block w-full bg-slate-950 p-4 print:bg-white"
                      title={ehPdf ? 'Abrir PDF' : 'Clique para ampliar'}
                    >
                      {!ehDataUrlComprovanteValida(anexo.data_url) ? (
                        <p className="text-xs text-rose-400 py-4 text-center">
                          Formato de anexo inválido.
                        </p>
                      ) : ehPdf ? (
                        <PdfPreviewImages
                          dataUrl={anexo.data_url}
                          nomeArquivo={anexo.nome}
                          altPrefix={`${rotuloAnexo} - ${d.estabelecimento}`}
                        />
                      ) : (
                        <>
                          <img
                            src={anexo.data_url}
                            alt={`${rotuloAnexo} - ${d.estabelecimento}`}
                            className="w-full max-h-80 object-contain mx-auto rounded"
                          />
                          <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity print:hidden">
                            <ZoomIn className="w-6 h-6 text-white" />
                          </span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {anexosAdiantamentos.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 print:text-black">
              Anexos de Adiantamentos ({anexosAdiantamentos.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {anexosAdiantamentos.map(({ adiantamento: a, anexo, indice, totalNoObjeto }) => {
                const origem = mapaNome.get(a.origem_id) ?? '?';
                const destino = mapaNome.get(a.destino_id) ?? '?';
                const ehPdf = isPdfDataUrl(anexo.data_url);
                const rotuloAnexo = `${labelTipoAnexo(anexo.tipo)}${
                  totalNoObjeto > 1 ? ` (${indice}/${totalNoObjeto})` : ''
                }`;
                return (
                  <article
                    key={`${a.id}-${anexo.id}`}
                    className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300"
                  >
                    <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-start justify-between gap-2 print:bg-white print:border-slate-300">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-400 print:text-black">
                          Adiantamento · {rotuloAnexo}
                        </p>
                        <h4 className="text-xs font-bold text-white truncate print:text-black">
                          {origem} → {destino}
                        </h4>
                        <p className="text-[10px] text-slate-400 mt-0.5 print:text-black">
                          {formatarDataBR(a.data)} · {a.forma_pagamento}
                          {a.observacoes ? ` · ${a.observacoes}` : ''}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-xs text-white tabular-nums shrink-0 print:text-black">
                        {formatarBRL(a.valor)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFotoModal({
                          src: anexo.data_url,
                          titulo: `Adiantamento: ${origem} → ${destino} — ${rotuloAnexo}`,
                          nomeArquivo: anexo.nome,
                        })
                      }
                      className="relative group block w-full bg-slate-950 p-4 print:bg-white"
                      title={ehPdf ? 'Abrir PDF' : 'Clique para ampliar'}
                    >
                      {!ehDataUrlComprovanteValida(anexo.data_url) ? (
                        <p className="text-xs text-rose-400 py-4 text-center">
                          Formato de anexo inválido.
                        </p>
                      ) : ehPdf ? (
                        <PdfPreviewImages
                          dataUrl={anexo.data_url}
                          nomeArquivo={anexo.nome}
                          altPrefix={`${rotuloAnexo} - ${origem} para ${destino}`}
                        />
                      ) : (
                        <>
                          <img
                            src={anexo.data_url}
                            alt={`${rotuloAnexo} - ${origem} para ${destino}`}
                            className="w-full max-h-80 object-contain mx-auto rounded"
                          />
                          <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity print:hidden">
                            <ZoomIn className="w-6 h-6 text-white" />
                          </span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho Empresarial */}
      <div className="rounded-xl bg-[#0c131f] border border-slate-800 p-5 print:bg-white print:border-0 print:border-b-2 print:border-black print:rounded-none print:px-0 print:pt-0 print:pb-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 print:text-slate-500">
              {evento.nome} · {formatarPeriodoEvento(evento.data_inicio, evento.data_fim)}
            </p>
            <h1 className="text-xl font-bold tracking-tight text-white print:text-slate-900">
              {TITULOS_SUB[subAtiva]}
            </h1>
            <p className="text-[11px] text-slate-500 print:text-slate-600">
              {seloStatus} · {participantes.length} participante(s) · Emitido em {dataEmissao}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            {subAtiva === 'geral' && (totalComprovantes > 0 || anexosResponsavelCount > 0) && (
              <label className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={incluirAnexosGeral}
                  onChange={(e) => setIncluirAnexosGeral(e.target.checked)}
                  className="accent-cyan-500 rounded"
                />
                Incluir anexos ({totalComprovantes})
              </label>
            )}
            {((subAtiva === 'geral' && incluirAnexosGeral) || subAtiva === 'comprovantes') &&
              anexosResponsavelCount > 0 && (
                <label className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={incluirAnexosResponsavel}
                    onChange={(e) => setIncluirAnexosResponsavel(e.target.checked)}
                    className="accent-teal-500 rounded"
                  />
                  Incluir pgto. ao responsável ({anexosResponsavelCount})
                </label>
              )}
            <button
              type="button"
              disabled={gerandoPdf}
              onClick={() => void handleBaixarPdf()}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-white disabled:opacity-60 text-slate-900 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {gerandoPdf ? 'Gerando PDF...' : 'Baixar PDF'}
            </button>
            <button
              type="button"
              onClick={handleImprimirPdf}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Imprimir
            </button>
            <button
              type="button"
              onClick={handleCompartilhar}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              {copiado ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Copiado
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" /> WhatsApp
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                exportarEventoXlsx(evento, participantes, despesas, adiantamentos, resumo)
              }
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-400" /> Excel
            </button>
            <button
              type="button"
              onClick={() => exportarEventoCsv(evento, participantes, despesas)}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" /> CSV
            </button>
          </div>
        </div>

        {/* Sub-abas limpas com sublinhado */}
        <div className="mt-5 -mb-5 border-t border-slate-800/80 flex items-center gap-1 overflow-x-auto print:hidden">
          {(
            [
              { id: 'geral', label: 'Geral' },
              { id: 'categorias', label: 'Categorias & Itens' },
              { id: 'pessoas', label: 'Por Pessoa' },
              { id: 'adiantamentos', label: `Adiantamentos (${adiantamentos.length})` },
              {
                id: 'pendentes',
                label: `Pendentes (${relPendentes.com_responsavel.length + relPendentes.sem_responsavel.length})`,
              },
              {
                id: 'comprovantes',
                label: `Comprovantes (${totalComprovantes})`,
              },
            ] as const
          ).map((tab) => {
            const ativa = subAtiva === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubAtiva(tab.id)}
                className={`px-3 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                  ativa
                    ? 'border-cyan-400 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 0. Relatório Geral */}
      {subAtiva === 'geral' && (
        <section className="space-y-5">
          {/* Faixa de KPIs Executivos */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300 print:divide-slate-300">
            <div className="p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 print:text-slate-500">
                Total Pago
              </p>
              <p className="mt-1 font-mono font-bold text-lg text-white tabular-nums print:text-slate-900">
                {formatarBRL(resumo.total)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 print:text-slate-500">
                Pendente (a pagar)
              </p>
              <p className="mt-1 font-mono font-bold text-lg text-amber-300 tabular-nums print:text-amber-800">
                {formatarBRL(resumo.total_pendente)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 print:text-slate-500">
                Total Previsto
              </p>
              <p className="mt-1 font-mono font-bold text-lg text-slate-100 tabular-nums print:text-slate-900">
                {formatarBRL(resumo.total_previsto)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 print:text-slate-500">
                Adiantamentos
              </p>
              <p className="mt-1 font-mono font-bold text-lg text-teal-300 tabular-nums print:text-teal-800">
                {formatarBRL(relAdiantamentos.total)}
              </p>
              {relAdiantamentos.total_previsto_centavos > 0 && (
                <p className="text-[10px] font-mono text-amber-300 print:text-black">
                  Previsto: {formatarBRL(relAdiantamentos.total_previsto)}
                </p>
              )}
            </div>
          </div>

          {/* Tabela de Despesas */}
          <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 print:bg-slate-100 print:border-slate-300">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                Despesas ({despesas.length})
              </h2>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums print:text-slate-600">
                Total previsto: {formatarBRL(resumo.total_previsto)}
              </span>
            </div>
            {despesas.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">
                Nenhuma despesa cadastrada neste evento.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Data</th>
                      <th className="py-2.5 px-3 font-semibold">Descrição</th>
                      <th className="py-2.5 px-3 font-semibold">Situação</th>
                      <th className="py-2.5 px-3 font-semibold">Pagador / Resp.</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                    {despesas.map((d) => {
                      const ehPendente = d.status === 'pendente';
                      const pagador = d.pagador_id
                        ? mapaNome.get(d.pagador_id) ?? 'Desconhecido'
                        : 'A definir';
                      return (
                        <tr key={d.id} className="hover:bg-slate-800/20 print:hover:bg-transparent">
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                            {formatarDataBR(d.data_despesa)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-white print:text-slate-900">
                            {d.estabelecimento}
                            <span className="block text-[10px] font-normal text-slate-500 print:text-slate-500">
                              {d.forma_pagamento} · {d.itens.length} item(ns)
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide ${
                                ehPendente
                                  ? 'text-amber-300 print:text-amber-800'
                                  : 'text-emerald-400 print:text-emerald-800'
                              }`}
                            >
                              {ehPendente ? 'Pendente' : 'Paga'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap print:text-slate-700">
                            {pagador}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                            {formatarBRL(d.valor_total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-700 bg-slate-900/40 font-semibold text-slate-200 print:border-slate-400 print:bg-slate-50 print:text-slate-900">
                      <td colSpan={4} className="py-2.5 px-4 text-right text-[11px] uppercase tracking-wider text-slate-400 print:text-slate-600">
                        Total pago: {formatarBRL(resumo.total)} · Pendente: {formatarBRL(resumo.total_pendente)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatarBRL(resumo.total_previsto)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Tabela de Despesas em aberto por pessoa */}
          {detalhesPendentes.length > 0 && (
            <div className="space-y-3 print-avoid-break">
              {detalhesPendentes.map((det) => (
                <div
                  key={`aberto-geral-${det.despesa.id}`}
                  className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print:bg-white print:border-slate-300"
                >
                  <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/60 print:bg-white print:border-slate-300">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-black">
                      Em aberto por pessoa — {det.despesa.estabelecimento} ({det.qtd_pagos}/{det.qtd_total} pagaram)
                    </h2>
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums print:text-black">
                      Resp.: {det.responsavel_nome} · Recebido: {formatarBRL(det.recebido)} · Falta: {formatarBRL(det.falta)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-black print:text-black">
                          <th className="py-2 px-4 font-semibold">Pessoa</th>
                          <th className="py-2 px-3 font-semibold text-right">Cota</th>
                          <th className="py-2 px-3 font-semibold text-right">Pago</th>
                          <th className="py-2 px-3 font-semibold text-right">Falta</th>
                          <th className="py-2 px-4 font-semibold text-right">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 print:divide-slate-300">
                        {det.pessoas.map((pes) => (
                          <tr key={pes.participante_id}>
                            <td className="py-2 px-4 font-medium text-white print:text-black">
                              {pes.nome}
                              {pes.destino_nome && (
                                <span className="ml-1.5 text-[10px] font-normal text-slate-400 print:text-black">
                                  (p/ {pes.destino_nome})
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums print:text-black">
                              {formatarBRL(pes.cota)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-teal-300 tabular-nums print:text-black">
                              {pes.pago_centavos > 0 ? formatarBRL(pes.pago) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-amber-300 tabular-nums print:text-black">
                              {pes.falta_centavos > 0 ? formatarBRL(pes.falta) : '—'}
                            </td>
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  pes.quitado
                                    ? 'text-emerald-400 print:text-black'
                                    : 'text-amber-300 print:text-black'
                                }`}
                              >
                                {pes.quitado ? 'Pago' : 'Em aberto'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tabela de Adiantamentos Gerais (caixa) */}
          <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 print:bg-slate-100 print:border-slate-300">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                Adiantamentos Gerais ({relAdiantamentos.gerais.length})
              </h2>
              <span className="text-[11px] text-teal-300 font-mono font-semibold tabular-nums print:text-teal-800">
                Confirmado: {formatarBRL(relAdiantamentos.total_gerais)}
                {relAdiantamentos.total_previsto_centavos > 0
                  ? ` · Previsto: ${formatarBRL(relAdiantamentos.total_previsto)}`
                  : ''}
              </span>
            </div>
            {relAdiantamentos.gerais.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">
                Nenhum adiantamento geral registrado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Data</th>
                      <th className="py-2.5 px-3 font-semibold">Origem → Destino</th>
                      <th className="py-2.5 px-3 font-semibold">Motivo / Referência</th>
                      <th className="py-2.5 px-3 font-semibold">Situação</th>
                      <th className="py-2.5 px-3 font-semibold">Forma</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                    {relAdiantamentos.gerais.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-800/20 print:hover:bg-transparent">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                          {formatarDataBR(a.data)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap print:text-slate-900">
                          {a.origem_nome}{' '}
                          <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                          {a.destino_nome}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 print:text-slate-700">
                          {a.observacoes || (
                            <span className="text-slate-600 italic print:text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide ${
                              a.status === 'previsto'
                                ? 'text-amber-300 print:text-black'
                                : 'text-emerald-400 print:text-black'
                            }`}
                          >
                            {a.status === 'previsto' ? 'Previsto' : 'Confirmado'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap print:text-slate-600">
                          {a.forma_pagamento}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                          {formatarBRL(a.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-700 bg-slate-900/40 font-semibold text-slate-200 print:border-slate-400 print:bg-slate-50 print:text-slate-900">
                      <td colSpan={5} className="py-2.5 px-4 text-right text-[11px] uppercase tracking-wider text-slate-400 print:text-slate-600">
                        Total confirmado{relAdiantamentos.total_previsto_centavos > 0 ? ` (Previsto: ${formatarBRL(relAdiantamentos.total_previsto)})` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatarBRL(relAdiantamentos.total_gerais)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Categorias (resumo pagas) */}
          {resumo.por_categoria.length > 0 && (
            <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-slate-900/60 print:bg-slate-100 print:border-slate-300">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                  Resumo por Categoria (pagas)
                </h2>
                <span className="text-[11px] text-slate-400 print:text-slate-600">
                  {resumo.total_itens} item(ns)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                      <th className="py-2 px-4 font-semibold">Categoria</th>
                      <th className="py-2 px-3 font-semibold text-right">Itens</th>
                      <th className="py-2 px-3 font-semibold text-right">%</th>
                      <th className="py-2 px-4 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                    {resumo.por_categoria.map((cat) => (
                      <tr key={cat.categoria}>
                        <td className="py-2 px-4 text-slate-200 print:text-slate-900">
                          <span
                            className="inline-block w-2 h-2 rounded-full mr-2 align-middle"
                            style={{ backgroundColor: cat.cor }}
                          />
                          {cat.categoria}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-400 print:text-slate-600">
                          {cat.quantidade_itens}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-400 print:text-slate-600">
                          {cat.porcentagem}%
                        </td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-white tabular-nums print:text-slate-900">
                          {formatarBRL(cat.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Saldo por Participante + Acerto Mínimo */}
          {participantes.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-avoid-break">
              <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print:bg-white print:border-slate-300">
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 text-xs font-bold uppercase tracking-wider text-slate-200 print:bg-slate-100 print:border-slate-300 print:text-slate-800">
                  Saldo por Participante
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                        <th className="py-2 px-4 font-semibold">Pessoa</th>
                        <th className="py-2 px-2 font-semibold text-right">Cota</th>
                        <th className="py-2 px-2 font-semibold text-right">Desp. pagas</th>
                        <th className="py-2 px-2 font-semibold text-right">Adiant. env.</th>
                        <th className="py-2 px-2 font-semibold text-right">Adiant. prev.</th>
                        <th className="py-2 px-2 font-semibold text-right">Adiant. rec.</th>
                        <th className="py-2 px-2 font-semibold text-right">Prev. desp.</th>
                        <th className="py-2 px-4 font-semibold text-right">Saldo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                      {resumo.por_participante.map((r) => {
                        const positivo = r.saldo_centavos > 0;
                        const negativo = r.saldo_centavos < 0;
                        return (
                          <tr key={r.participante.id}>
                            <td className="py-2 px-4 font-medium text-white whitespace-nowrap print:text-slate-900">
                              {r.participante.nome}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap print:text-slate-700">
                              {formatarBRL(r.cota)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap print:text-slate-700">
                              {formatarBRL(r.despesas_pagas)}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-teal-300 tabular-nums whitespace-nowrap print:text-black">
                              {r.adiantamentos_enviados_centavos > 0
                                ? formatarBRL(r.adiantamentos_enviados)
                                : '—'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-amber-300 tabular-nums whitespace-nowrap print:text-black">
                              {r.adiantamentos_previstos_centavos > 0
                                ? formatarBRL(r.adiantamentos_previstos)
                                : '—'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap print:text-black">
                              {r.adiantamentos_recebidos_centavos > 0
                                ? formatarBRL(r.adiantamentos_recebidos)
                                : '—'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono text-amber-300 tabular-nums whitespace-nowrap print:text-amber-800">
                              {r.cota_pendente_centavos > 0 ? formatarBRL(r.cota_pendente) : '—'}
                            </td>
                            <td
                              className={`py-2 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                positivo
                                  ? 'text-emerald-400 print:text-emerald-800'
                                  : negativo
                                  ? 'text-rose-400 print:text-rose-800'
                                  : 'text-slate-400 print:text-slate-600'
                              }`}
                            >
                              {positivo ? '+' : ''}
                              {formatarBRL(r.saldo)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="px-4 py-2 border-t border-slate-800/70 text-[10px] text-slate-400 print:border-slate-300 print:text-black">
                  Saldo = (Desp. pagas + Adiant. env.) − (Cota + Adiant. rec.). Despesas pendentes entram em <strong>Prev. desp.</strong> até serem pagas.
                  {resumo.por_participante.some((r) => r.cota_fixa_centavos > 0) && (
                    <>
                      {' '}Cotas fixas aplicadas:{' '}
                      {resumo.por_participante
                        .filter((r) => r.cota_fixa_centavos > 0)
                        .map((r) => `${r.participante.nome} (${formatarBRL(r.cota_fixa)})`)
                        .join(', ')}{' '}
                      — abatidas igualmente dos demais.
                    </>
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print:bg-white print:border-slate-300">
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 text-xs font-bold uppercase tracking-wider text-slate-200 print:bg-slate-100 print:border-slate-300 print:text-slate-800">
                  Acerto de Contas Sugerido
                </div>
                {resumo.acerto_minimo.length === 0 ? (
                  <p className="p-6 text-center text-xs text-emerald-300 print:text-emerald-700">
                    Tudo quitado! Nenhuma transferência pendente.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                          <th className="py-2 px-4 font-semibold">Transferência</th>
                          <th className="py-2 px-3 font-semibold">Pix Destino</th>
                          <th className="py-2 px-4 font-semibold text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                        {resumo.acerto_minimo.map((t, idx) => (
                          <tr key={`${t.de.id}-${t.para.id}-${idx}`}>
                            <td className="py-2.5 px-4 font-medium text-white whitespace-nowrap print:text-slate-900">
                              {t.de.nome}{' '}
                              <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                              {t.para.nome}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400 truncate max-w-[140px] print:text-slate-600">
                              {t.para.chave_pix || '—'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                              {formatarBRL(t.valor)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {incluirAnexosGeral && totalComprovantes > 0 && renderizarAnexosAuditoria(true)}
        </section>
      )}

      {/* 1. Categorias & Itens */}
      {subAtiva === 'categorias' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-400 print:text-slate-700">
              Total exibido:{' '}
              <strong className="font-mono text-white print:text-slate-900 tabular-nums">
                {formatarBRL(relCategorias.total)}
              </strong>{' '}
              · {relCategorias.total_itens} item(ns)
            </p>
            <select
              value={filtroStatusCat}
              onChange={(e) =>
                setFiltroStatusCat(e.target.value as 'todas' | 'pagas' | 'pendentes')
              }
              aria-label="Filtrar status no relatório"
              className="rounded-lg bg-[#0c131f] border border-slate-700 px-3 py-1.5 text-xs text-slate-200 print:hidden"
            >
              <option value="todas">Pagas + Pendentes</option>
              <option value="pagas">Somente pagas</option>
              <option value="pendentes">Somente pendentes</option>
            </select>
          </div>

          {relCategorias.grupos.length === 0 ? (
            <div className="rounded-xl bg-[#0c131f] border border-slate-800 p-8 text-center text-xs text-slate-500">
              Nenhum item encontrado para o filtro selecionado.
            </div>
          ) : (
            relCategorias.grupos.map((grupo) => (
              <div
                key={grupo.categoria}
                className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300"
              >
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-2 print:bg-slate-100 print:border-slate-300">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: grupo.cor }}
                    />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-white truncate print:text-slate-900">
                      {grupo.categoria} ({grupo.quantidade_itens})
                    </h2>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums text-xs">
                    <span className="font-bold text-white print:text-slate-900">
                      {formatarBRL(grupo.valor)}
                    </span>
                    <span className="ml-2 text-slate-400 print:text-slate-600">
                      {grupo.porcentagem}%
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                        <th className="py-2 px-4 font-semibold">Data</th>
                        <th className="py-2 px-3 font-semibold">Item</th>
                        <th className="py-2 px-3 font-semibold">Estabelecimento</th>
                        <th className="py-2 px-3 font-semibold">Pagador / Resp.</th>
                        <th className="py-2 px-3 font-semibold">Status</th>
                        <th className="py-2 px-4 font-semibold text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                      {grupo.itens.map((item) => (
                        <tr key={`${item.despesa_id}-${item.id}`}>
                          <td className="py-2 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                            {formatarDataBR(item.data_despesa)}
                          </td>
                          <td className="py-2 px-3 font-medium text-white print:text-slate-900">
                            {item.descricao}
                            <span className="block text-[10px] font-normal text-slate-500">
                              {item.quantidade} {item.unidade} · Div.:{' '}
                              {item.participantes_nomes.length === participantes.length
                                ? 'Todos'
                                : item.participantes_nomes.join(', ')}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-300 print:text-slate-700">
                            {item.estabelecimento}
                          </td>
                          <td className="py-2 px-3 text-slate-300 whitespace-nowrap print:text-slate-700">
                            {item.pagador_nome}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-semibold uppercase ${
                                item.status === 'pendente'
                                  ? 'text-amber-300 print:text-amber-800'
                                  : 'text-emerald-400 print:text-emerald-800'
                              }`}
                            >
                              {item.status === 'pendente' ? 'Pendente' : 'Paga'}
                            </span>
                          </td>
                          <td className="py-2 px-4 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                            {formatarBRL(item.valor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* 2. Por Pessoa */}
      {subAtiva === 'pessoas' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-400 print:text-slate-700">
              {relPessoasFiltrado.length} participante(s) exibido(s)
            </p>
            <select
              value={filtroPessoaId}
              onChange={(e) => setFiltroPessoaId(e.target.value)}
              aria-label="Filtrar participante no relatório"
              className="rounded-lg bg-[#0c131f] border border-slate-700 px-3 py-1.5 text-xs text-slate-200 print:hidden"
            >
              <option value="todas">Todos os participantes</option>
              {participantes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </div>

          {relPessoasFiltrado.map((rp) => {
            const r = rp.resumo;
            const positivo = r.saldo_centavos > 0;
            const negativo = r.saldo_centavos < 0;
            return (
              <div
                key={r.participante.id}
                className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300"
              >
                <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-2 print:bg-slate-100 print:border-slate-300">
                  <div>
                    <h2 className="text-sm font-bold text-white print:text-slate-900">
                      {r.participante.nome}
                    </h2>
                    {r.participante.chave_pix && (
                      <p className="text-[10px] text-slate-400 font-mono print:text-slate-600">
                        Pix: {r.participante.chave_pix}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-mono font-bold text-sm tabular-nums ${
                        positivo
                          ? 'text-emerald-400 print:text-emerald-800'
                          : negativo
                          ? 'text-rose-400 print:text-rose-800'
                          : 'text-slate-300 print:text-slate-700'
                      }`}
                    >
                      {positivo ? '+' : ''}
                      {formatarBRL(r.saldo)}
                    </span>
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">
                      {positivo ? 'a receber' : negativo ? 'a pagar' : 'quitado'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80 border-b border-slate-800/80 text-xs font-mono tabular-nums print:divide-slate-200 print:border-slate-300">
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] uppercase text-slate-400 font-sans">Cota paga</p>
                    <p className="font-semibold text-white print:text-slate-900">
                      {formatarBRL(r.cota)}
                    </p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] uppercase text-slate-400 font-sans">Despesas pagas</p>
                    <p className="font-semibold text-white print:text-slate-900">
                      {formatarBRL(r.despesas_pagas)}
                    </p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] uppercase text-slate-400 font-sans">Adiant. env. / rec.</p>
                    <p className="font-semibold text-slate-200 print:text-slate-900">
                      {formatarBRL(r.adiantamentos_enviados)} /{' '}
                      {formatarBRL(r.adiantamentos_recebidos)}
                    </p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] uppercase text-slate-400 font-sans">Previsto restante</p>
                    <p className="font-semibold text-amber-300 print:text-amber-800">
                      {formatarBRL(r.cota_pendente)}
                    </p>
                  </div>
                </div>

                {rp.itens_rateados.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800/70 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                          <th className="py-2 px-4 font-semibold">Data</th>
                          <th className="py-2 px-3 font-semibold">Item</th>
                          <th className="py-2 px-3 font-semibold">Estabelecimento</th>
                          <th className="py-2 px-3 font-semibold text-right">Total ÷ Qtd</th>
                          <th className="py-2 px-4 font-semibold text-right">Parte</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 print:divide-slate-200">
                        {rp.itens_rateados.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                              {formatarDataBR(item.data_despesa)}
                            </td>
                            <td className="py-2 px-3 text-slate-200 print:text-slate-900">
                              {item.descricao}
                              {item.status === 'pendente' && (
                                <span className="ml-1.5 text-[9px] font-semibold uppercase text-amber-300 print:text-amber-800">
                                  (Pendente)
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-400 print:text-slate-600">
                              {item.estabelecimento}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                              {formatarBRL(item.valor_item)} ÷ {item.dividido_entre_qtd}
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-semibold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                              {formatarBRL(item.minha_parte)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 3. Adiantamentos */}
      {subAtiva === 'adiantamentos' && (
        <section className="space-y-4">
          <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
            <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between print:bg-slate-100 print:border-slate-300">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                Resumo por Participante
              </h2>
              <span className="font-mono font-bold text-sm text-teal-300 tabular-nums print:text-teal-800">
                Total: {formatarBRL(relAdiantamentos.total)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                    <th className="py-2 px-4 font-semibold">Participante</th>
                    <th className="py-2 px-3 font-semibold text-right">Enviado</th>
                    <th className="py-2 px-3 font-semibold text-right">Recebido</th>
                    <th className="py-2 px-4 font-semibold text-right">Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                  {relAdiantamentos.por_pessoa
                    .filter((p) => p.enviado_centavos > 0 || p.recebido_centavos > 0)
                    .map((p) => (
                      <tr key={p.participante.id}>
                        <td className="py-2 px-4 font-medium text-white print:text-slate-900">
                          {p.participante.nome}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums print:text-slate-700">
                          {formatarBRL(p.enviado)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums print:text-slate-700">
                          {formatarBRL(p.recebido)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-white tabular-nums print:text-slate-900">
                          {formatarBRL(p.liquido)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
            <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-2 print:bg-slate-100 print:border-slate-300">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                Adiantamentos Gerais ({relAdiantamentos.gerais.length})
              </span>
              <span className="text-[11px] font-mono text-teal-300 tabular-nums print:text-black">
                Confirmado: {formatarBRL(relAdiantamentos.total_gerais)}
                {relAdiantamentos.total_previsto_centavos > 0
                  ? ` · Previsto: ${formatarBRL(relAdiantamentos.total_previsto)}`
                  : ''}
              </span>
            </div>
            {relAdiantamentos.gerais.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                Nenhum adiantamento geral registrado.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Data</th>
                      <th className="py-2.5 px-3 font-semibold">Origem → Destino</th>
                      <th className="py-2.5 px-3 font-semibold">Motivo / Referência</th>
                      <th className="py-2.5 px-3 font-semibold">Situação</th>
                      <th className="py-2.5 px-3 font-semibold">Forma</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                    {relAdiantamentos.gerais.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                          {formatarDataBR(a.data)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap print:text-slate-900">
                          {a.origem_nome}{' '}
                          <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                          {a.destino_nome}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 print:text-slate-800">
                          {a.observacoes || (
                            <span className="text-slate-600 italic print:text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide ${
                              a.status === 'previsto'
                                ? 'text-amber-300 print:text-black'
                                : 'text-emerald-400 print:text-black'
                            }`}
                          >
                            {a.status === 'previsto' ? 'Previsto' : 'Confirmado'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap print:text-slate-600">
                          {a.forma_pagamento}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                          {formatarBRL(a.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-700 bg-slate-900/40 font-semibold text-slate-200 print:border-slate-400 print:bg-slate-50 print:text-slate-900">
                      <td colSpan={5} className="py-2.5 px-4 text-right text-[11px] uppercase tracking-wider text-slate-400 print:text-slate-600">
                        Total confirmado{relAdiantamentos.total_previsto_centavos > 0 ? ` (Previsto: ${formatarBRL(relAdiantamentos.total_previsto)})` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatarBRL(relAdiantamentos.total_gerais)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {relAdiantamentos.parciais_despesas.length > 0 && (
            <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
              <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 print:bg-slate-100 print:border-slate-300">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-slate-800">
                    Pagamentos parciais de despesas pendentes ({relAdiantamentos.parciais_despesas.length})
                  </span>
                  <p className="text-[10px] text-slate-400 mt-0.5 print:text-slate-600">
                    Registrados via botão &ldquo;Já pagou&rdquo; nas despesas em aberto; exibidos à parte para não se confundirem com adiantamentos de caixa.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-300 tabular-nums print:text-black">
                  Total: {formatarBRL(relAdiantamentos.total_parciais)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Data</th>
                      <th className="py-2.5 px-3 font-semibold">Origem → Destino</th>
                      <th className="py-2.5 px-3 font-semibold">Despesa vinculada</th>
                      <th className="py-2.5 px-3 font-semibold">Forma</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                    {relAdiantamentos.parciais_despesas.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                          {formatarDataBR(a.data)}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-white whitespace-nowrap print:text-slate-900">
                          {a.origem_nome}{' '}
                          <ArrowRight className="inline w-3 h-3 text-slate-500 mx-0.5" />{' '}
                          {a.destino_nome}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 print:text-slate-800">
                          {a.despesa_nome || a.observacoes || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap print:text-slate-600">
                          {a.forma_pagamento}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-white tabular-nums whitespace-nowrap print:text-slate-900">
                          {formatarBRL(a.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-700 bg-slate-900/40 font-semibold text-slate-200 print:border-slate-400 print:bg-slate-50 print:text-slate-900">
                      <td colSpan={4} className="py-2.5 px-4 text-right text-[11px] uppercase tracking-wider text-slate-400 print:text-slate-600">
                        Total parcial
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatarBRL(relAdiantamentos.total_parciais)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. Despesas Pendentes */}
      {subAtiva === 'pendentes' && (
        <section className="space-y-4">
          <div className="rounded-xl bg-[#0c131f] border border-slate-800 px-5 py-4 flex items-center justify-between print-avoid-break print:bg-white print:border-slate-300">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300 print:text-amber-800">
                Total Pendente (a pagar)
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 print:text-slate-600">
                Não entram no acerto de contas até serem marcadas como pagas.
              </p>
            </div>
            <span className="font-mono font-bold text-xl text-amber-300 tabular-nums shrink-0 print:text-amber-800">
              {formatarBRL(relPendentes.total)}
            </span>
          </div>

          {relPendentes.com_responsavel.length === 0 &&
          relPendentes.sem_responsavel.length === 0 ? (
            <div className="rounded-xl bg-[#0c131f] border border-slate-800 p-8 text-center text-xs text-emerald-300 print:bg-white print:text-emerald-700">
              Tudo pago! Nenhuma despesa pendente neste evento.
            </div>
          ) : (
            <>
              {relPendentes.sem_responsavel.length > 0 && (
                <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
                  <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 text-xs font-bold uppercase tracking-wider text-rose-300 print:bg-slate-100 print:border-slate-300 print:text-rose-800">
                    Sem pagador definido ({relPendentes.sem_responsavel.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                          <th className="py-2 px-4 font-semibold">Data</th>
                          <th className="py-2 px-3 font-semibold">Descrição</th>
                          <th className="py-2 px-3 font-semibold">Itens</th>
                          <th className="py-2 px-4 font-semibold text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                        {relPendentes.sem_responsavel.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                              {formatarDataBR(d.data_despesa)}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-white print:text-slate-900">
                              {d.estabelecimento}
                            </td>
                            <td className="py-2.5 px-3 text-slate-400 print:text-slate-600">
                              {d.itens.length}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-200 tabular-nums whitespace-nowrap print:text-slate-900">
                              {formatarBRL(d.valor_total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {relPendentes.com_responsavel.length > 0 && (
                <div className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300">
                  <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 text-xs font-bold uppercase tracking-wider text-amber-300 print:bg-slate-100 print:border-slate-300 print:text-amber-800">
                    Com responsável definido ({relPendentes.com_responsavel.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-slate-300 print:text-slate-600">
                          <th className="py-2 px-4 font-semibold">Data</th>
                          <th className="py-2 px-3 font-semibold">Descrição</th>
                          <th className="py-2 px-3 font-semibold">Responsável</th>
                          <th className="py-2 px-4 font-semibold text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 print:divide-slate-200">
                        {relPendentes.com_responsavel.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap print:text-slate-600">
                              {formatarDataBR(d.data_despesa)}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-white print:text-slate-900">
                              {d.estabelecimento}
                            </td>
                            <td className="py-2.5 px-3 text-slate-300 print:text-slate-700">
                              {mapaNome.get(d.pagador_id) ?? 'Desconhecido'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-amber-200 tabular-nums whitespace-nowrap print:text-slate-900">
                              {formatarBRL(d.valor_total)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Detalhamento de quem já pagou vs. quem falta pagar em cada despesa pendente */}
              {detalhesPendentes.map((det) => (
                <div
                  key={`aberto-pend-${det.despesa.id}`}
                  className="rounded-xl bg-[#0c131f] border border-slate-800 overflow-hidden print-avoid-break print:bg-white print:border-slate-300"
                >
                  <div className="px-4 py-3 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 print:bg-white print:border-slate-300">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200 print:text-black">
                      Em aberto por pessoa — {det.despesa.estabelecimento} ({det.qtd_pagos}/{det.qtd_total} pagaram)
                    </h2>
                    <span className="text-[11px] font-mono text-slate-300 tabular-nums print:text-black">
                      Resp.: {det.responsavel_nome} · Recebido: {formatarBRL(det.recebido)} · Falta: {formatarBRL(det.falta)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400 print:border-black print:text-black">
                          <th className="py-2 px-4 font-semibold">Pessoa</th>
                          <th className="py-2 px-3 font-semibold text-right">Cota</th>
                          <th className="py-2 px-3 font-semibold text-right">Pago</th>
                          <th className="py-2 px-3 font-semibold text-right">Falta</th>
                          <th className="py-2 px-4 font-semibold text-right">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 print:divide-slate-300">
                        {det.pessoas.map((pes) => (
                          <tr key={pes.participante_id}>
                            <td className="py-2 px-4 font-medium text-white print:text-black">
                              {pes.nome}
                              {pes.destino_nome && (
                                <span className="ml-1.5 text-[10px] font-normal text-slate-400 print:text-black">
                                  (p/ {pes.destino_nome})
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-300 tabular-nums print:text-black">
                              {formatarBRL(pes.cota)}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-teal-300 tabular-nums print:text-black">
                              {pes.pago_centavos > 0 ? formatarBRL(pes.pago) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-semibold text-amber-300 tabular-nums print:text-black">
                              {pes.falta_centavos > 0 ? formatarBRL(pes.falta) : '—'}
                            </td>
                            <td className="py-2 px-4 text-right whitespace-nowrap">
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${
                                  pes.quitado
                                    ? 'text-emerald-400 print:text-black'
                                    : 'text-amber-300 print:text-black'
                                }`}
                              >
                                {pes.quitado ? 'Pago' : 'Em aberto'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </>
          )}
        </section>
      )}

      {/* 5. Comprovantes / Auditoria de Notas e PIX */}
      {subAtiva === 'comprovantes' && (
        <section className="space-y-4">
          <p className="text-xs text-slate-400 print:text-black">
            {totalComprovantes} anexo(s) arquivado(s) ({anexosDespesas.length} de despesa · {anexosAdiantamentos.length} de adiantamento).
          </p>
          {renderizarAnexosAuditoria(false)}
        </section>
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
