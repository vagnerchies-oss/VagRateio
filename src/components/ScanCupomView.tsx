import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FORMAS_PAGAMENTO,
  type AnexoArquivo,
  type Despesa,
  type FormaPagamento,
  type ItemDespesa,
  type Participante,
  type StatusDespesa,
} from '../types';
import { CATEGORIAS_EVENTO } from '../lib/categories';
import { obterDataLocalHoje } from '../lib/date';
import { lerCupomComGemini } from '../lib/gemini-ocr';
import { compactarImagemParaAuditoria } from '../lib/image';
import {
  arredondarMoeda,
  deCentavos,
  diferencaAbsolutaEmCentavos,
  dividirValor,
  formatarBRL,
  somarValores,
} from '../lib/money';
import { gerarId } from '../lib/storage';
import { AnexosEditor } from './AnexosEditor';
import { CurrencyInput } from './CurrencyInput';

interface ScanCupomViewProps {
  eventoId: string;
  participantes: Participante[];
  encerrado: boolean;
  geminiApiKey: string;
  onIrParaAjustes: () => void;
  onIrParaPessoas: () => void;
  onSalvarDespesa: (despesa: Despesa) => Promise<void>;
  onConcluido: () => void;
}

export function ScanCupomView({
  eventoId,
  participantes,
  encerrado,
  geminiApiKey,
  onIrParaAjustes,
  onIrParaPessoas,
  onSalvarDespesa,
  onConcluido,
}: ScanCupomViewProps) {
  const todosIds = participantes.map((p) => p.id);
  const idsSemCotaFixa = participantes
    .filter((p) => !(p.cota_fixa && p.cota_fixa > 0))
    .map((p) => p.id);
  const idsPadraoRateio = idsSemCotaFixa.length > 0 ? idsSemCotaFixa : todosIds;
  const cameraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);

  const [statusDespesa, setStatusDespesa] = useState<StatusDespesa>('paga');
  const [pagadorId, setPagadorId] = useState(participantes[0]?.id ?? '');
  const [salvando, setSalvando] = useState(false);
  const [dataDespesa, setDataDespesa] = useState(obterDataLocalHoje());
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>('PIX');
  const [estabelecimento, setEstabelecimento] = useState('');
  const [totalLidoNota, setTotalLidoNota] = useState<number | undefined>(undefined);
  const [modeloUtilizado, setModeloUtilizado] = useState('');
  const [itens, setItens] = useState<ItemDespesa[]>([]);
  const [fotoComprovante, setFotoComprovante] = useState<string | null>(null);
  const [anexosExtras, setAnexosExtras] = useState<AnexoArquivo[]>([]);
  const [zoomAberto, setZoomAberto] = useState(false);

  const [carregando, setCarregando] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [erro, setErro] = useState('');

  if (encerrado) {
    return (
      <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-6 text-center space-y-2">
        <Lock className="w-7 h-7 text-amber-300 mx-auto" />
        <h2 className="text-sm font-bold text-amber-200">Evento encerrado</h2>
        <p className="text-xs text-slate-300">
          Reabra o evento na aba Resumo para escanear novos cupons fiscais.
        </p>
      </div>
    );
  }

  if (participantes.length === 0) {
    return (
      <div className="rounded-2xl bg-[#0c131f] border border-slate-800 p-6 text-center space-y-3">
        <Users className="w-7 h-7 text-cyan-400 mx-auto" />
        <h2 className="text-sm font-bold text-white">Cadastre os participantes primeiro</h2>
        <p className="text-xs text-slate-400">
          Você precisa de pelo menos 1 pessoa no evento para informar quem pagou o cupom.
        </p>
        <button
          type="button"
          onClick={onIrParaPessoas}
          className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-semibold"
        >
          Ir para Pessoas
        </button>
      </div>
    );
  }

  const somaItens = somarValores(itens.map((i) => i.valor_total));
  const difCentavos =
    totalLidoNota !== undefined ? diferencaAbsolutaEmCentavos(totalLidoNota, somaItens) : 0;

  const processarArquivo = async (file: File) => {
    const mimeValido = /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type);
    const extValida = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
    if ((file.type && !mimeValido) || !extValida) {
      setErro('Envie uma foto válida (JPEG, PNG, WEBP ou HEIC).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setErro('Imagem muito grande. Limite de 12 MB.');
      return;
    }

    setErro('');
    setCarregando(true);
    setStatusMsg('Preparando imagem...');

    try {
      const [resultado, fotoDataUrl] = await Promise.all([
        lerCupomComGemini(file, geminiApiKey, (msg) => setStatusMsg(msg)),
        compactarImagemParaAuditoria(file).catch(() => null),
      ]);
      setFotoComprovante(fotoDataUrl);
      setEstabelecimento(resultado.estabelecimento);
      if (resultado.data_despesa) setDataDespesa(resultado.data_despesa);
      if (resultado.forma_pagamento) setFormaPagamento(resultado.forma_pagamento);
      setTotalLidoNota(resultado.total_lido_nota);
      setModeloUtilizado(resultado.modelo_utilizado);
      setItens(
        resultado.itens.map((item) => ({
          id: gerarId(),
          descricao: item.descricao,
          categoria: item.categoria,
          quantidade: item.quantidade,
          unidade: item.unidade,
          valor_unitario: item.valor_unitario,
          valor_total: item.valor_total,
          participantes_ids: [...idsPadraoRateio],
        }))
      );
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao ler o cupom.');
    } finally {
      setCarregando(false);
      setStatusMsg('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processarArquivo(file);
    }
    e.target.value = '';
  };

  const atualizarItem = (id: string, patch: Partial<ItemDespesa>) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const atualizado = { ...item, ...patch };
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

  const togglePart = (itemId: string, pid: string) => {
    setItens((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const tem = item.participantes_ids.includes(pid);
        if (tem && item.participantes_ids.length === 1) return item;
        return {
          ...item,
          participantes_ids: tem
            ? item.participantes_ids.filter((id) => id !== pid)
            : [...item.participantes_ids, pid],
        };
      })
    );
  };

  const aplicarAjusteDiferenca = () => {
    if (totalLidoNota === undefined) return;
    const diff = arredondarMoeda(totalLidoNota - somaItens);
    if (diff === 0) return;
    setItens((prev) => [
      ...prev,
      {
        id: gerarId(),
        descricao: diff < 0 ? 'Desconto global do cupom' : 'Taxa / Ajuste do cupom',
        categoria: 'Desconto / Ajuste',
        quantidade: 1,
        unidade: 'UN',
        valor_unitario: diff,
        valor_total: diff,
        participantes_ids: [...todosIds],
      },
    ]);
  };

  const handleSalvar = async () => {
    if (salvando) return;
    if (statusDespesa === 'paga' && (!pagadorId || !participantes.some((p) => p.id === pagadorId))) {
      setErro('Selecione quem pagou o cupom.');
      return;
    }
    if (itens.length === 0 || somaItens === 0) {
      setErro('Adicione ao menos um item com valor diferente de zero.');
      return;
    }

    const agora = new Date().toISOString();
    const anexosFinais: AnexoArquivo[] = [
      ...(fotoComprovante
        ? [
            {
              id: gerarId(),
              data_url: fotoComprovante,
              nome: `${(estabelecimento.trim() || 'cupom').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`,
              tipo: 'cupom' as const,
            },
          ]
        : []),
      ...anexosExtras,
    ];
    const despesa: Despesa = {
      id: gerarId(),
      evento_id: eventoId,
      pagador_id: pagadorId,
      status: statusDespesa,
      estabelecimento: estabelecimento.trim() || 'Cupom Fiscal',
      data_despesa: dataDespesa,
      forma_pagamento: formaPagamento,
      valor_total: somaItens,
      origem: 'cupom_ia',
      anexos: anexosFinais.length > 0 ? anexosFinais : undefined,
      itens,
      created_at: agora,
      updated_at: agora,
    };

    setSalvando(true);
    try {
      await onSalvarDespesa(despesa);
      setItens([]);
      setTotalLidoNota(undefined);
      setEstabelecimento('');
      setFotoComprovante(null);
      setAnexosExtras([]);
      setStatusDespesa('paga');
      setZoomAberto(false);
      onConcluido();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao salvar despesa.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">Ler Cupom Fiscal</h2>
        <p className="text-xs text-slate-400">
          Confira e edite os itens extraídos antes de salvar. A foto é compactada e arquivada junto com a despesa para auditoria.
        </p>
      </div>

      {!geminiApiKey && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-2 text-xs">
            <p className="text-amber-100 font-semibold">
              Configure sua chave gratuita do Google Gemini
            </p>
            <p className="text-slate-300">
              Como o app roda 100% no seu celular sem servidor, a leitura de fotos usa a sua própria chave do Google AI Studio (salva apenas neste aparelho).
            </p>
            <button
              type="button"
              onClick={onIrParaAjustes}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs"
            >
              Configurar em Ajustes
            </button>
          </div>
        </div>
      )}

      {erro && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {erro}
        </div>
      )}

      {/* Etapa 1: Upload da foto */}
      {itens.length === 0 && (
        <div className="rounded-2xl bg-[#0c131f] border border-slate-800 p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Situação do pagamento
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusDespesa('paga');
                  setErro('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  statusDespesa === 'paga'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Paga
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusDespesa('pendente');
                  setErro('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  statusDespesa === 'pendente'
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Pendente (a pagar)
              </button>
            </div>
            {statusDespesa === 'pendente' && (
              <p className="mt-1.5 text-[11px] text-amber-300/90">
                O cupom fica arquivado, mas não entra no acerto de contas até ser marcado como pago.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {statusDespesa === 'pendente'
                  ? 'Responsável pelo pagamento (opcional)'
                  : 'Quem pagou esta nota?'}
              </label>
              <select
                value={pagadorId}
                onChange={(e) => setPagadorId(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white"
              >
                <option value="">
                  {statusDespesa === 'pendente' ? 'A definir' : 'Selecione quem pagou'}
                </option>
                {participantes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Forma de pagamento
              </label>
              <select
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value as FormaPagamento)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white"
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
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={galeriaRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="hidden"
            onChange={handleFileChange}
          />

          {carregando ? (
            <div className="py-10 text-center space-y-2">
              <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-white">{statusMsg || 'Analisando cupom...'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={!geminiApiKey}
                onClick={() => cameraRef.current?.click()}
                className="py-4 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-600/20"
              >
                <Camera className="w-5 h-5" /> Tirar foto da nota
              </button>
              <button
                type="button"
                disabled={!geminiApiKey}
                onClick={() => galeriaRef.current?.click()}
                className="py-4 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Upload className="w-5 h-5 text-cyan-400" /> Escolher da galeria
              </button>
            </div>
          )}
        </div>
      )}

      {/* Etapa 2: Revisão dos itens extraídos */}
      {itens.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#0c131f] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-400">
                Prévia para conferência · {itens.length} itens ({modeloUtilizado})
              </span>
              <button
                type="button"
                onClick={() => {
                  setItens([]);
                  setTotalLidoNota(undefined);
                  setFotoComprovante(null);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Descartar
              </button>
            </div>

            {fotoComprovante && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setZoomAberto(true)}
                  className="relative group shrink-0 w-16 h-20 rounded-lg overflow-hidden border border-slate-700"
                  title="Ampliar foto da nota"
                >
                  <img
                    src={fotoComprovante}
                    alt="Prévia da nota fiscal"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <ZoomIn className="w-4 h-4 text-white" />
                  </span>
                </button>
                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                    Foto da nota anexada
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Toque na miniatura para ampliar e conferir os valores antes de confirmar.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFotoComprovante(null)}
                    className="text-[10px] text-rose-400 hover:underline"
                  >
                    Remover foto (não arquivar)
                  </button>
                </div>
              </div>
            )}

            <AnexosEditor
              anexos={anexosExtras}
              onChange={setAnexosExtras}
              tituloObjeto={estabelecimento.trim() || 'Cupom Fiscal'}
              tipoPadrao="cupom"
              label="Mais fotos do cupom longo ou comprovante PIX (opcional)"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusDespesa('paga');
                  setErro('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  statusDespesa === 'paga'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Paga
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusDespesa('pendente');
                  setErro('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                  statusDespesa === 'pendente'
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Pendente (a pagar)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={estabelecimento}
                onChange={(e) => setEstabelecimento(e.target.value)}
                placeholder="Estabelecimento"
                className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <select
                value={pagadorId}
                onChange={(e) => setPagadorId(e.target.value)}
                className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="">
                  {statusDespesa === 'pendente' ? 'Responsável: A definir' : 'Selecione quem pagou'}
                </option>
                {participantes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {statusDespesa === 'pendente' ? `Resp.: ${p.nome}` : `Pago por ${p.nome}`}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={dataDespesa}
                onChange={(e) => setDataDespesa(e.target.value)}
                className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <select
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value as FormaPagamento)}
                className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {FORMAS_PAGAMENTO.map((fp) => (
                  <option key={fp} value={fp}>
                    {fp}
                  </option>
                ))}
              </select>
            </div>

            {/* Banner de reconciliação matemática */}
            <div
              className={`rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs border ${
                difCentavos > 1
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {difCentavos > 1 ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span>
                  Soma dos itens:{' '}
                  <strong className="font-mono">{formatarBRL(somaItens)}</strong>
                  {totalLidoNota !== undefined && (
                    <>
                      {' '}
                      · Total lido:{' '}
                      <strong className="font-mono">{formatarBRL(totalLidoNota)}</strong>
                    </>
                  )}
                </span>
              </div>
              {difCentavos > 1 && totalLidoNota !== undefined && (
                <button
                  type="button"
                  onClick={aplicarAjusteDiferenca}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px]"
                >
                  Adicionar ajuste ({formatarBRL(deCentavos((totalLidoNota - somaItens) * 100))})
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {itens.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#0c131f] border border-slate-800 p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.descricao}
                    onChange={(e) => atualizarItem(item.id, { descricao: e.target.value })}
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setItens((prev) => prev.filter((i) => i.id !== item.id))}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-12 gap-2">
                  <select
                    value={item.categoria}
                    onChange={(e) => atualizarItem(item.id, { categoria: e.target.value })}
                    className="col-span-6 rounded-lg bg-slate-950 border border-slate-800 px-2 py-2 text-xs text-white"
                  >
                    {CATEGORIAS_EVENTO.map((c) => (
                      <option key={c.nome} value={c.nome}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                  <div className="col-span-6">
                    <CurrencyInput
                      value={item.valor_total}
                      onChange={(v) => atualizarItem(item.id, { valor_total: v })}
                      allowNegative
                      className="text-xs py-1.5"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {participantes.map((p) => {
                    const ativo = item.participantes_ids.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePart(item.id, p.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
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
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 justify-between items-center pt-1">
            <button
              type="button"
              onClick={() =>
                setItens((prev) => [
                  ...prev,
                  {
                    id: gerarId(),
                    descricao: 'Item manual',
                    categoria: 'Outros',
                    quantidade: 1,
                    unidade: 'UN',
                    valor_unitario: 0,
                    valor_total: 0,
                    participantes_ids: [...idsPadraoRateio],
                  },
                ])
              }
              className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Item
            </button>

            <button
              type="button"
              onClick={handleSalvar}
              disabled={salvando}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 disabled:opacity-50 text-white text-sm font-bold shadow-lg shadow-cyan-600/20"
            >
              {salvando ? 'Salvando...' : `Confirmar e Salvar (${formatarBRL(somaItens)})`}
            </button>
          </div>
        </div>
      )}

      {zoomAberto && fotoComprovante && (
        <div
          onClick={() => setZoomAberto(false)}
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomAberto(false)}
            aria-label="Fechar ampliação"
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-white hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={fotoComprovante}
            alt="Nota fiscal ampliada"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
