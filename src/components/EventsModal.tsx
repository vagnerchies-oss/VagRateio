import React, { useRef, useState } from 'react';
import { Calendar, CheckCircle2, Lock, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Evento, PacoteEventoJson } from '../types';
import { formatarPeriodoEvento, obterDataLocalHoje } from '../lib/date';
import { MAX_IMPORT_JSON_BYTES, validarPacoteEventoJson } from '../lib/exporters';
import { gerarId } from '../lib/storage';

interface EventsModalProps {
  aberto: boolean;
  onFechar: () => void;
  eventos: Evento[];
  eventoAtivoId: string | null;
  onSelecionar: (eventoId: string) => void;
  onSalvarEvento: (evento: Evento) => Promise<void>;
  onExcluirEvento: (eventoId: string) => Promise<void>;
  onImportarEvento: (pacote: PacoteEventoJson, modo: 'substituir' | 'copia') => Promise<void>;
}

export function EventsModal({
  aberto,
  onFechar,
  eventos,
  eventoAtivoId,
  onSelecionar,
  onSalvarEvento,
  onExcluirEvento,
  onImportarEvento,
}: EventsModalProps) {
  const [criando, setCriando] = useState(eventos.length === 0);
  const [nome, setNome] = useState('');
  const [dataInicio, setDataInicio] = useState(obterDataLocalHoje());
  const [dataFim, setDataFim] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [pacoteConflito, setPacoteConflito] = useState<PacoteEventoJson | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!aberto) return null;

  const resetForm = () => {
    setNome('');
    setDataInicio(obterDataLocalHoje());
    setDataFim('');
    setObservacoes('');
    setErro('');
  };

  const handleCriar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      setErro('Informe o nome do evento (ex.: Jantar no Márcio, Viagem Serra).');
      return;
    }
    if (dataFim && dataFim < dataInicio) {
      setErro('A data final não pode ser anterior à data inicial.');
      return;
    }

    const agora = new Date().toISOString();
    const novo: Evento = {
      id: gerarId(),
      nome: nomeLimpo,
      data_inicio: dataInicio,
      data_fim: dataFim || undefined,
      observacoes: observacoes.trim() || undefined,
      status: 'ativo',
      created_at: agora,
      updated_at: agora,
    };

    setSalvando(true);
    try {
      await onSalvarEvento(novo);
      resetForm();
      setCriando(false);
      onSelecionar(novo.id);
      onFechar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao criar evento.');
    } finally {
      setSalvando(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro('');
    if (file.size > MAX_IMPORT_JSON_BYTES) {
      setErro('Arquivo JSON muito grande (limite de 25 MB).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const texto = await file.text();
      const raw = JSON.parse(texto) as unknown;
      const pacote = validarPacoteEventoJson(raw);
      const jaExiste = eventos.some((ev) => ev.id === pacote.evento.id);
      if (jaExiste) {
        setPacoteConflito(pacote);
      } else {
        await onImportarEvento(pacote, 'substituir');
        onFechar();
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao importar arquivo JSON.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#0c131f] border border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Meus Eventos</h2>
            <p className="text-xs text-slate-400">Jantares, festas e viagens independentes</p>
          </div>
          {eventos.length > 0 && (
            <button
              type="button"
              onClick={onFechar}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {erro && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {erro}
            </div>
          )}

          {pacoteConflito && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <p className="text-xs text-amber-200">
                O evento <strong>{pacoteConflito.evento.nome}</strong> já existe neste aparelho. O que deseja fazer?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={async () => {
                    if (salvando) return;
                    setSalvando(true);
                    setErro('');
                    try {
                      await onImportarEvento(pacoteConflito, 'substituir');
                      setPacoteConflito(null);
                      onFechar();
                    } catch (err) {
                      setErro(err instanceof Error ? err.message : 'Erro ao substituir evento.');
                    } finally {
                      setSalvando(false);
                    }
                  }}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-500 disabled:opacity-50 text-slate-950 font-semibold text-xs"
                >
                  Substituir atual
                </button>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={async () => {
                    if (salvando) return;
                    setSalvando(true);
                    setErro('');
                    try {
                      await onImportarEvento(pacoteConflito, 'copia');
                      setPacoteConflito(null);
                      onFechar();
                    } catch (err) {
                      setErro(err instanceof Error ? err.message : 'Erro ao importar cópia.');
                    } finally {
                      setSalvando(false);
                    }
                  }}
                  className="flex-1 py-2 px-3 rounded-lg bg-slate-800 disabled:opacity-50 text-white border border-slate-700 font-semibold text-xs"
                >
                  Importar como cópia
                </button>
              </div>
            </div>
          )}

          {/* Botões de ação */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setCriando((v) => !v);
                setErro('');
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-cyan-600/20"
            >
              <Plus className="w-4 h-4" />
              {criando ? 'Ver lista' : 'Novo Evento'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-2.5 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4 text-cyan-400" />
              Importar JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {criando ? (
            <form onSubmit={handleCriar} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Nome do evento *
                </label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Jantar na casa do Márcio, Viagem Gramado"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Data inicial *
                  </label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Data final (opcional)
                  </label>
                  <input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Ex.: Chácara do tio, dividir tudo menos bebida"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-sm transition-colors"
              >
                {salvando ? 'Criando...' : 'Criar e abrir evento'}
              </button>
            </form>
          ) : (
            <div className="space-y-2">
              {eventos.length === 0 && (
                <p className="text-center text-xs text-slate-500 py-6">
                  Nenhum evento cadastrado ainda. Crie o primeiro acima ou importe um arquivo JSON.
                </p>
              )}
              {eventos.map((ev) => {
                const selecionado = ev.id === eventoAtivoId;
                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-3.5 transition-colors flex items-center justify-between gap-3 ${
                      selecionado
                        ? 'bg-slate-800/80 border-cyan-500/50'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelecionar(ev.id);
                        onFechar();
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">
                          {ev.nome}
                        </span>
                        {selecionado && (
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-cyan-400" />
                        )}
                        {ev.status === 'encerrado' && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300">
                            <Lock className="w-2.5 h-2.5" /> Encerrado
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1">
                        <Calendar className="w-3 h-3" />
                        {formatarPeriodoEvento(ev.data_inicio, ev.data_fim)}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm(`Excluir o evento "${ev.nome}" e todos os seus dados?`)) {
                          await onExcluirEvento(ev.id);
                        }
                      }}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
                      title="Excluir evento"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
