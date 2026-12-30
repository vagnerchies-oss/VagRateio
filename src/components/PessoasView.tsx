import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  FORMAS_PAGAMENTO,
  type Adiantamento,
  type Despesa,
  type FormaPagamento,
  type Participante,
  type StatusAdiantamento,
} from '../types';
import { formatarDataBR, obterDataLocalHoje } from '../lib/date';
import { isPdfDataUrl, processarComprovanteParaAuditoria } from '../lib/image';
import { deCentavos, formatarBRL, paraCentavos } from '../lib/money';
import { gerarId } from '../lib/storage';
import { ComprovanteViewerModal } from './ComprovanteViewerModal';
import { CurrencyInput } from './CurrencyInput';

interface PessoasViewProps {
  eventoId: string;
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
  encerrado: boolean;
  onSalvarParticipante: (p: Participante) => Promise<void>;
  onSalvarParticipantes?: (lista: Participante[]) => Promise<void>;
  onExcluirParticipante: (id: string) => Promise<void>;
  onSalvarAdiantamentos: (lista: Adiantamento[]) => Promise<void>;
  onExcluirAdiantamento: (id: string) => Promise<void>;
}

export function PessoasView({
  eventoId,
  participantes,
  despesas,
  adiantamentos,
  encerrado,
  onSalvarParticipante,
  onSalvarParticipantes,
  onExcluirParticipante,
  onSalvarAdiantamentos,
  onExcluirAdiantamento,
}: PessoasViewProps) {
  const [nome, setNome] = useState('');
  const [chavePix, setChavePix] = useState('');
  const [erroPessoa, setErroPessoa] = useState('');
  const [buscaPessoa, setBuscaPessoa] = useState('');

  // Cadastro em lote
  const [mostrandoLote, setMostrandoLote] = useState(false);
  const [textoLote, setTextoLote] = useState('');
  const [resultadoLote, setResultadoLote] = useState('');

  // Estado de edição inline de participante
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editPix, setEditPix] = useState('');
  const [erroEdicao, setErroEdicao] = useState('');

  // Form de adiantamento (suporta múltiplas origens)
  const [mostrandoAd, setMostrandoAd] = useState(false);
  const [origensIds, setOrigensIds] = useState<string[]>([]);
  const [destinoId, setDestinoId] = useState('');
  const [valorAd, setValorAd] = useState(0);
  const [dataAd, setDataAd] = useState(obterDataLocalHoje());
  const [formaAd, setFormaAd] = useState<FormaPagamento>('PIX');
  const [statusAd, setStatusAd] = useState<StatusAdiantamento>('confirmado');
  const [obsAd, setObsAd] = useState('');
  const [comprovanteAd, setComprovanteAd] = useState<string | undefined>(undefined);
  const [comprovanteNomeAd, setComprovanteNomeAd] = useState<string | undefined>(undefined);
  const [erroAd, setErroAd] = useState('');
  const comprovanteAdRef = useRef<HTMLInputElement>(null);

  // Estado de edição inline de adiantamento
  const [editAdId, setEditAdId] = useState<string | null>(null);
  const [editAdOrigemId, setEditAdOrigemId] = useState('');
  const [editAdDestinoId, setEditAdDestinoId] = useState('');
  const [editAdValor, setEditAdValor] = useState(0);
  const [editAdData, setEditAdData] = useState('');
  const [editAdForma, setEditAdForma] = useState<FormaPagamento>('PIX');
  const [editAdObs, setEditAdObs] = useState('');
  const [editAdComprovante, setEditAdComprovante] = useState<string | undefined>(undefined);
  const [editAdComprovanteNome, setEditAdComprovanteNome] = useState<string | undefined>(undefined);
  const [erroEditAd, setErroEditAd] = useState('');
  const editComprovanteAdRef = useRef<HTMLInputElement>(null);

  const [comprovanteModal, setComprovanteModal] = useState<{
    src: string;
    titulo: string;
    nomeArquivo?: string;
  } | null>(null);

  const handleAnexarComprovanteAd = async (
    e: React.ChangeEvent<HTMLInputElement>,
    modo: 'novo' | 'editar'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await processarComprovanteParaAuditoria(file);
      if (modo === 'novo') {
        setComprovanteAd(res.dataUrl);
        setComprovanteNomeAd(res.nome);
        setErroAd('');
      } else {
        setEditAdComprovante(res.dataUrl);
        setEditAdComprovanteNome(res.nome);
        setErroEditAd('');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao anexar comprovante.';
      if (modo === 'novo') setErroAd(msg);
      else setErroEditAd(msg);
    }
  };

  const mapaNome = useMemo(
    () => new Map(participantes.map((p) => [p.id, p.nome])),
    [participantes]
  );

  const { totalAdiantamentos, totalAdiantamentosPrevistos } = useMemo(() => {
    let confCents = 0;
    let prevCents = 0;
    for (const a of adiantamentos) {
      const c = paraCentavos(a.valor);
      if (a.status === 'previsto') prevCents += c;
      else confCents += c;
    }
    return {
      totalAdiantamentos: deCentavos(confCents),
      totalAdiantamentosPrevistos: deCentavos(prevCents),
    };
  }, [adiantamentos]);

  const participantesFiltrados = useMemo(() => {
    const termo = buscaPessoa.trim().toLowerCase();
    if (!termo) return participantes;
    return participantes.filter(
      (p) =>
        p.nome.toLowerCase().includes(termo) ||
        (p.chave_pix?.toLowerCase().includes(termo) ?? false)
    );
  }, [participantes, buscaPessoa]);

  const previewLote = useMemo(() => {
    const existentes = new Set(participantes.map((p) => p.nome.toLowerCase()));
    const vistos = new Set<string>();
    const novos: { nome: string; chave_pix?: string }[] = [];
    let duplicados = 0;

    for (const raw of textoLote.split(/\r?\n/)) {
      const linha = raw.trim();
      if (!linha) continue;
      const partes = linha.split(/[;,]/);
      const nomeLimpo = partes[0]?.trim() ?? '';
      if (!nomeLimpo) continue;
      const chave = partes.slice(1).join(';').trim() || undefined;
      const lower = nomeLimpo.toLowerCase();
      if (existentes.has(lower) || vistos.has(lower)) {
        duplicados += 1;
        continue;
      }
      vistos.add(lower);
      novos.push({ nome: nomeLimpo, chave_pix: chave });
    }
    return { novos, duplicados };
  }, [textoLote, participantes]);

  const handleImportarLote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewLote.novos.length === 0) {
      setResultadoLote('Nenhum nome novo encontrado para adicionar.');
      return;
    }
    const baseMs = Date.now();
    const lista: Participante[] = previewLote.novos.map((item, idx) => ({
      id: gerarId(),
      evento_id: eventoId,
      nome: item.nome,
      chave_pix: item.chave_pix,
      created_at: new Date(baseMs + idx).toISOString(),
    }));

    if (onSalvarParticipantes) {
      await onSalvarParticipantes(lista);
    } else {
      for (const p of lista) {
        await onSalvarParticipante(p);
      }
    }

    setResultadoLote(
      `${lista.length} participante(s) adicionado(s)${
        previewLote.duplicados > 0 ? ` · ${previewLote.duplicados} duplicado(s) ignorado(s)` : ''
      }.`
    );
    setTextoLote('');
    setMostrandoLote(false);
  };

  const participanteVinculado = (id: string) => {
    const emDespesa = despesas.some(
      (d) =>
        d.pagador_id === id ||
        d.itens.some((i) => i.participantes_ids.includes(id))
    );
    const emAdiantamento = adiantamentos.some(
      (a) => a.origem_id === id || a.destino_id === id
    );
    return emDespesa || emAdiantamento;
  };

  const handleAddPessoa = async (e: React.FormEvent) => {
    e.preventDefault();
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      setErroPessoa('Informe o nome do participante.');
      return;
    }
    if (participantes.some((p) => p.nome.toLowerCase() === nomeLimpo.toLowerCase())) {
      setErroPessoa('Já existe um participante com este nome.');
      return;
    }

    await onSalvarParticipante({
      id: gerarId(),
      evento_id: eventoId,
      nome: nomeLimpo,
      chave_pix: chavePix.trim() || undefined,
      created_at: new Date().toISOString(),
    });
    setNome('');
    setChavePix('');
    setErroPessoa('');
  };

  const iniciarEdicao = (p: Participante) => {
    setEditandoId(p.id);
    setEditNome(p.nome);
    setEditPix(p.chave_pix ?? '');
    setErroEdicao('');
  };

  const cancelarEdicao = () => {
    setEditandoId(null);
    setEditNome('');
    setEditPix('');
    setErroEdicao('');
  };

  const handleSalvarEdicao = async (e: React.FormEvent, participante: Participante) => {
    e.preventDefault();
    const nomeLimpo = editNome.trim();
    if (!nomeLimpo) {
      setErroEdicao('Informe o nome do participante.');
      return;
    }
    if (
      participantes.some(
        (p) => p.id !== participante.id && p.nome.toLowerCase() === nomeLimpo.toLowerCase()
      )
    ) {
      setErroEdicao('Já existe um participante com este nome.');
      return;
    }

    await onSalvarParticipante({
      ...participante,
      nome: nomeLimpo,
      chave_pix: editPix.trim() || undefined,
    });
    cancelarEdicao();
  };

  const toggleOrigem = (id: string) => {
    setOrigensIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const [salvandoAd, setSalvandoAd] = useState(false);

  const handleSalvarAdiantamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvandoAd) return;
    setErroAd('');
    if (!destinoId) {
      setErroAd('Selecione quem recebeu o adiantamento.');
      return;
    }
    const origensValidas = origensIds.filter((id) =>
      participantes.some((p) => p.id === id)
    );
    if (origensValidas.length === 0) {
      setErroAd('Selecione ao menos uma origem.');
      return;
    }
    if (valorAd <= 0) {
      setErroAd('Informe um valor maior que zero.');
      return;
    }

    const agora = new Date().toISOString();
    const novos: Adiantamento[] = origensValidas.map((origem_id) => ({
      id: gerarId(),
      evento_id: eventoId,
      origem_id,
      destino_id: destinoId,
      valor: valorAd,
      data: dataAd,
      forma_pagamento: formaAd,
      status: statusAd,
      observacoes: obsAd.trim() || undefined,
      comprovante: comprovanteAd,
      comprovante_nome: comprovanteAd ? comprovanteNomeAd : undefined,
      created_at: agora,
    }));

    setSalvandoAd(true);
    try {
      await onSalvarAdiantamentos(novos);
      setOrigensIds([]);
      setValorAd(0);
      setStatusAd('confirmado');
      setObsAd('');
      setComprovanteAd(undefined);
      setComprovanteNomeAd(undefined);
      setMostrandoAd(false);
    } catch (err) {
      setErroAd(err instanceof Error ? err.message : 'Erro ao salvar adiantamento.');
    } finally {
      setSalvandoAd(false);
    }
  };

  const iniciarEdicaoAd = (a: Adiantamento) => {
    setEditAdId(a.id);
    setEditAdOrigemId(a.origem_id);
    setEditAdDestinoId(a.destino_id);
    setEditAdValor(a.valor);
    setEditAdData(a.data);
    setEditAdForma(a.forma_pagamento);
    setEditAdObs(a.observacoes ?? '');
    setEditAdComprovante(a.comprovante);
    setEditAdComprovanteNome(a.comprovante_nome);
    setErroEditAd('');
  };

  const cancelarEdicaoAd = () => {
    setEditAdId(null);
    setErroEditAd('');
  };

  const handleSalvarEdicaoAd = async (e: React.FormEvent, original: Adiantamento) => {
    e.preventDefault();
    if (!editAdOrigemId || !editAdDestinoId) {
      setErroEditAd('Selecione origem e destino.');
      return;
    }
    if (editAdValor <= 0) {
      setErroEditAd('Informe um valor maior que zero.');
      return;
    }
    await onSalvarAdiantamentos([
      {
        ...original,
        origem_id: editAdOrigemId,
        destino_id: editAdDestinoId,
        valor: editAdValor,
        data: editAdData,
        forma_pagamento: editAdForma,
        observacoes: editAdObs.trim() || undefined,
        comprovante: editAdComprovante,
        comprovante_nome: editAdComprovante ? editAdComprovanteNome : undefined,
      },
    ]);
    cancelarEdicaoAd();
  };

  return (
    <div className="space-y-5">
      {encerrado && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-center gap-2 text-xs text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          Evento encerrado. Reabra na aba Resumo para editar pessoas ou adiantamentos.
        </div>
      )}

      {/* Participantes */}
      <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">
            Participantes ({participantes.length})
          </h2>
          {!encerrado && (
            <button
              type="button"
              onClick={() => {
                setMostrandoLote((v) => !v);
                setResultadoLote('');
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
            >
              <Users className="w-3.5 h-3.5" />
              {mostrandoLote ? 'Fechar lote' : 'Adicionar em lote'}
            </button>
          )}
        </div>

        {resultadoLote && (
          <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
            {resultadoLote}
          </p>
        )}

        {mostrandoLote && !encerrado && (
          <form
            onSubmit={handleImportarLote}
            className="rounded-xl bg-slate-900/90 border border-cyan-500/40 p-3.5 space-y-2.5"
          >
            <div>
              <label
                htmlFor="lote-participantes"
                className="block text-xs font-medium text-slate-200 mb-1"
              >
                Cole os nomes (um por linha — opcionalmente <code className="text-cyan-300">Nome;Chave Pix</code>)
              </label>
              <textarea
                id="lote-participantes"
                value={textoLote}
                onChange={(e) => setTextoLote(e.target.value)}
                rows={5}
                placeholder={'Alex\nAngelina\nBilo;11999999999\nChapo'}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                {previewLote.novos.length} novo(s)
                {previewLote.duplicados > 0
                  ? ` · ${previewLote.duplicados} duplicado(s) ignorado(s)`
                  : ''}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMostrandoLote(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
                >
                  Importar ({previewLote.novos.length})
                </button>
              </div>
            </div>
          </form>
        )}

        {participantes.length > 5 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={buscaPessoa}
              onChange={(e) => setBuscaPessoa(e.target.value)}
              placeholder="Buscar participante..."
              aria-label="Buscar participante"
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-8 pr-8 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            {buscaPessoa && (
              <button
                type="button"
                onClick={() => setBuscaPessoa('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {!encerrado && (
          <form onSubmit={handleAddPessoa} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome (ex.: Márcio, Ana)"
                className="sm:col-span-5 rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <input
                type="text"
                value={chavePix}
                onChange={(e) => setChavePix(e.target.value)}
                placeholder="Chave Pix (opcional)"
                className="sm:col-span-5 rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="submit"
                className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <UserPlus className="w-4 h-4" /> Add
              </button>
            </div>
            {erroPessoa && <p className="text-xs text-rose-400">{erroPessoa}</p>}
          </form>
        )}

        {participantes.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Nenhum participante cadastrado neste evento.
          </p>
        ) : (
          <div className="space-y-2">
            {participantesFiltrados.map((p) => {
              const vinculado = participanteVinculado(p.id);
              const emEdicao = editandoId === p.id && !encerrado;

              if (emEdicao) {
                return (
                  <form
                    key={p.id}
                    onSubmit={(e) => void handleSalvarEdicao(e, p)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        cancelarEdicao();
                      }
                    }}
                    className="rounded-xl bg-slate-900 border border-cyan-500/50 p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor={`edit-nome-${p.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Nome
                        </label>
                        <input
                          id={`edit-nome-${p.id}`}
                          type="text"
                          value={editNome}
                          onChange={(e) => setEditNome(e.target.value)}
                          autoFocus
                          placeholder="Nome do participante"
                          className="w-full rounded-xl bg-slate-950 border border-slate-700/80 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-pix-${p.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Chave Pix (opcional)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id={`edit-pix-${p.id}`}
                            type="text"
                            value={editPix}
                            onChange={(e) => setEditPix(e.target.value)}
                            placeholder="CPF, e-mail, telefone ou aleatória"
                            className={`w-full rounded-xl bg-slate-950 border border-slate-700/80 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none ${
                              editPix ? 'pr-8' : ''
                            }`}
                          />
                          {editPix && (
                            <button
                              type="button"
                              onClick={() => setEditPix('')}
                              aria-label="Remover chave Pix"
                              title="Remover chave Pix"
                              className="absolute right-2 p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {erroEdicao && <p className="text-xs text-rose-400">{erroEdicao}</p>}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelarEdicao}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Salvar
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={p.id}
                  className="rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-white truncate">{p.nome}</p>
                    {p.chave_pix && (
                      <p className="text-[11px] text-slate-400 font-mono truncate">
                        Pix: {p.chave_pix}
                      </p>
                    )}
                  </div>
                  {!encerrado && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => iniciarEdicao(p)}
                        aria-label={`Editar ${p.nome}`}
                        title="Editar participante"
                        className="p-2 rounded-lg text-slate-500 hover:text-cyan-400 hover:bg-cyan-950/30 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (vinculado) {
                            window.alert(
                              `${p.nome} já está vinculado a despesas ou adiantamentos. Remova os lançamentos antes de excluir.`
                            );
                            return;
                          }
                          if (window.confirm(`Remover ${p.nome} do evento?`)) {
                            await onExcluirParticipante(p.id);
                          }
                        }}
                        aria-label={`Remover ${p.nome}`}
                        className={`p-2 rounded-lg transition-colors ${
                          vinculado
                            ? 'text-slate-600 hover:text-amber-400'
                            : 'text-slate-500 hover:text-rose-400 hover:bg-rose-950/30'
                        }`}
                        title={vinculado ? 'Vinculado a lançamentos' : 'Remover participante'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Adiantamentos / Transferências */}
      <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
              <Wallet className="w-4 h-4 text-teal-400" />
              Adiantamentos ({adiantamentos.length})
              <span className="ml-1 px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/30 font-mono text-[11px] font-semibold text-teal-300 tabular-nums">
                {formatarBRL(totalAdiantamentos)}
              </span>
              {totalAdiantamentosPrevistos > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                  Previsto: {formatarBRL(totalAdiantamentosPrevistos)}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-slate-400">
              Dinheiro entregue antecipadamente (não soma no custo total).
            </p>
          </div>
          {!encerrado && participantes.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setMostrandoAd((v) => !v);
                if (!destinoId && participantes[0]) setDestinoId(participantes[0].id);
              }}
              className="shrink-0 px-3 py-2 rounded-xl bg-teal-600/20 hover:bg-teal-600/30 border border-teal-500/40 text-teal-200 text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Registrar
            </button>
          )}
        </div>

        {mostrandoAd && !encerrado && (
          <form
            onSubmit={handleSalvarAdiantamento}
            className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-3"
          >
            {erroAd && <p className="text-xs text-rose-400">{erroAd}</p>}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Situação do adiantamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStatusAd('confirmado')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    statusAd === 'confirmado'
                      ? 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Confirmado (já recebido)
                </button>
                <button
                  type="button"
                  onClick={() => setStatusAd('previsto')}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    statusAd === 'previsto'
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Previsto (combinado)
                </button>
              </div>
              {statusAd === 'previsto' && (
                <p className="mt-1.5 text-[11px] text-amber-300/90">
                  Não entra no saldo até você confirmar o recebimento.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Quem recebeu? (destino / caixa)
              </label>
              <select
                value={destinoId}
                onChange={(e) => setDestinoId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
              >
                {participantes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Quem enviou? (pode marcar vários)
                </label>
                <button
                  type="button"
                  onClick={() => setOrigensIds(participantes.map((p) => p.id))}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Todos
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {participantes.map((p) => {
                  const sel = origensIds.includes(p.id);
                  const ehDestino = p.id === destinoId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleOrigem(p.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        sel
                          ? 'bg-teal-500/20 text-teal-200 border-teal-500/50'
                          : 'bg-slate-950 text-slate-400 border-slate-800'
                      }`}
                    >
                      {p.nome}
                      {ehDestino && (
                        <>
                          {' '}
                          <span className="text-[10px] opacity-70">(destino)</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Valor (por pessoa)
                </label>
                <CurrencyInput value={valorAd} onChange={setValorAd} className="text-xs py-2" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Forma</label>
                <select
                  value={formaAd}
                  onChange={(e) => setFormaAd(e.target.value as FormaPagamento)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2.5 text-xs text-white"
                >
                  {FORMAS_PAGAMENTO.map((fp) => (
                    <option key={fp} value={fp}>
                      {fp}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-slate-300 mb-1">Data</label>
                <input
                  type="date"
                  value={dataAd}
                  onChange={(e) => setDataAd(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <input
              type="text"
              value={obsAd}
              onChange={(e) => setObsAd(e.target.value)}
              placeholder="Observação opcional (ex.: adiantamento p/ carne)"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500"
            />

            <div className="space-y-1">
              <input
                ref={comprovanteAdRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
                className="hidden"
                onChange={(e) => void handleAnexarComprovanteAd(e, 'novo')}
              />
              {comprovanteAd ? (
                <div className="rounded-xl bg-slate-950 border border-teal-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setComprovanteModal({
                        src: comprovanteAd,
                        titulo: 'Comprovante do adiantamento',
                        nomeArquivo: comprovanteNomeAd,
                      })
                    }
                    className="min-w-0 flex items-center gap-1.5 text-teal-300 hover:underline text-left"
                  >
                    {isPdfDataUrl(comprovanteAd) ? (
                      <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    )}
                    <span className="truncate">{comprovanteNomeAd || 'comprovante'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setComprovanteAd(undefined);
                      setComprovanteNomeAd(undefined);
                    }}
                    className="text-[11px] text-rose-400 hover:underline shrink-0"
                  >
                    Remover
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => comprovanteAdRef.current?.click()}
                  className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-dashed border-slate-700 text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Paperclip className="w-3.5 h-3.5 text-teal-400" />
                  Anexar comprovante PIX (imagem ou PDF)
                </button>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMostrandoAd(false)}
                className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold"
              >
                Salvar adiantamento
              </button>
            </div>
          </form>
        )}

        {adiantamentos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Nenhum adiantamento registrado.
          </p>
        ) : (
          <div className="space-y-2">
            {adiantamentos.map((a) => {
              const emEdicaoAd = editAdId === a.id && !encerrado;
              const origemNome = mapaNome.get(a.origem_id) ?? '?';
              const destinoNome = mapaNome.get(a.destino_id) ?? '?';

              if (emEdicaoAd) {
                return (
                  <form
                    key={a.id}
                    onSubmit={(e) => void handleSalvarEdicaoAd(e, a)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        cancelarEdicaoAd();
                      }
                    }}
                    className="rounded-xl bg-slate-900 border border-teal-500/50 p-3 space-y-2.5"
                  >
                    {erroEditAd && <p className="text-xs text-rose-400">{erroEditAd}</p>}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor={`edit-ad-origem-${a.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Quem enviou
                        </label>
                        <select
                          id={`edit-ad-origem-${a.id}`}
                          value={editAdOrigemId}
                          onChange={(e) => setEditAdOrigemId(e.target.value)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                        >
                          {participantes.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-ad-destino-${a.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Quem recebeu
                        </label>
                        <select
                          id={`edit-ad-destino-${a.id}`}
                          value={editAdDestinoId}
                          onChange={(e) => setEditAdDestinoId(e.target.value)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                        >
                          {participantes.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                          Valor
                        </label>
                        <CurrencyInput
                          value={editAdValor}
                          onChange={setEditAdValor}
                          className="text-xs py-2"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-ad-forma-${a.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Forma
                        </label>
                        <select
                          id={`edit-ad-forma-${a.id}`}
                          value={editAdForma}
                          onChange={(e) => setEditAdForma(e.target.value as FormaPagamento)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                        >
                          {FORMAS_PAGAMENTO.map((fp) => (
                            <option key={fp} value={fp}>
                              {fp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label
                          htmlFor={`edit-ad-data-${a.id}`}
                          className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                        >
                          Data
                        </label>
                        <input
                          id={`edit-ad-data-${a.id}`}
                          type="date"
                          value={editAdData}
                          onChange={(e) => setEditAdData(e.target.value)}
                          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-ad-obs-${a.id}`}
                        className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1"
                      >
                        Motivo / Observação (opcional)
                      </label>
                      <input
                        id={`edit-ad-obs-${a.id}`}
                        type="text"
                        value={editAdObs}
                        onChange={(e) => setEditAdObs(e.target.value)}
                        autoFocus
                        placeholder="Ex.: Adiantamento geral, Ref.: Camisetas"
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <input
                        ref={editComprovanteAdRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => void handleAnexarComprovanteAd(e, 'editar')}
                      />
                      {editAdComprovante ? (
                        <div className="rounded-xl bg-slate-950 border border-teal-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setComprovanteModal({
                                src: editAdComprovante,
                                titulo: `Adiantamento ${origemNome} → ${destinoNome}`,
                                nomeArquivo: editAdComprovanteNome,
                              })
                            }
                            className="min-w-0 flex items-center gap-1.5 text-teal-300 hover:underline text-left"
                          >
                            {isPdfDataUrl(editAdComprovante) ? (
                              <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                            )}
                            <span className="truncate">
                              {editAdComprovanteNome || 'comprovante'}
                            </span>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => editComprovanteAdRef.current?.click()}
                              className="text-[11px] text-slate-300 hover:text-white"
                            >
                              Trocar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditAdComprovante(undefined);
                                setEditAdComprovanteNome(undefined);
                              }}
                              className="text-[11px] text-rose-400 hover:underline"
                            >
                              Remover
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => editComprovanteAdRef.current?.click()}
                          className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-dashed border-slate-700 text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5"
                        >
                          <Paperclip className="w-3.5 h-3.5 text-teal-400" />
                          Anexar comprovante PIX (imagem ou PDF)
                        </button>
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelarEdicaoAd}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Salvar
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={a.id}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                    a.status === 'previsto'
                      ? 'bg-amber-950/15 border-amber-500/40'
                      : 'bg-slate-900/80 border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs font-semibold text-white">
                      <span className="text-cyan-300">{origemNome}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-teal-300">{destinoNome}</span>
                      {a.status === 'previsto' && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-semibold text-amber-300">
                          <Clock className="w-2.5 h-2.5" /> Previsto
                        </span>
                      )}
                    </div>
                    {a.observacoes && (
                      <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                        {a.observacoes}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span>
                        {formatarDataBR(a.data)} · {a.forma_pagamento}
                      </span>
                      {a.comprovante && (
                        <button
                          type="button"
                          onClick={() =>
                            setComprovanteModal({
                              src: a.comprovante!,
                              titulo: `Adiantamento ${origemNome} → ${destinoNome} (${formatarBRL(a.valor)})`,
                              nomeArquivo: a.comprovante_nome,
                            })
                          }
                          className="inline-flex items-center gap-1 text-cyan-300 hover:underline font-medium"
                        >
                          {isPdfDataUrl(a.comprovante) ? (
                            <FileText className="w-3 h-3 text-rose-400" />
                          ) : (
                            <ImageIcon className="w-3 h-3 text-cyan-400" />
                          )}
                          Ver comprovante
                        </button>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`font-mono font-bold text-sm tabular-nums mr-1 ${
                        a.status === 'previsto' ? 'text-amber-200' : 'text-white'
                      }`}
                    >
                      {formatarBRL(a.valor)}
                    </span>
                    {!encerrado && (
                      <>
                        {a.status === 'previsto' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onSalvarAdiantamentos([
                                { ...a, status: 'confirmado' },
                              ]);
                            }}
                            aria-label={`Confirmar adiantamento de ${origemNome}`}
                            title="Confirmar recebimento"
                            className="p-1.5 rounded-lg text-amber-300 hover:text-emerald-300 hover:bg-emerald-950/30 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => iniciarEdicaoAd(a)}
                          aria-label={`Editar adiantamento de ${origemNome}`}
                          title="Editar adiantamento"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-teal-400 hover:bg-teal-950/30 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm('Excluir este adiantamento?')) {
                              await onExcluirAdiantamento(a.id);
                            }
                          }}
                          aria-label={`Excluir adiantamento de ${origemNome}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {comprovanteModal && (
        <ComprovanteViewerModal
          src={comprovanteModal.src}
          titulo={comprovanteModal.titulo}
          nomeArquivo={comprovanteModal.nomeArquivo}
          onFechar={() => setComprovanteModal(null)}
        />
      )}
    </div>
  );
}
