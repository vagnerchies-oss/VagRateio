import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Loader2 } from 'lucide-react';
import type {
  Adiantamento,
  Despesa,
  Evento,
  PacoteEventoJson,
  Participante,
} from './types';
import { calcularResumoEvento } from './lib/split';
import { obterDataLocalHoje } from './lib/date';
import {
  carregarDadosEvento,
  excluirAdiantamento,
  excluirDespesa,
  excluirEvento,
  excluirParticipante,
  gerarId,
  importarPacoteEvento,
  isGeminiApiKeySomenteSessao,
  lerEventoAtivoId,
  lerGeminiApiKey,
  limparTodosDadosLocais,
  listarEventos,
  salvarAdiantamentos,
  salvarDespesa,
  salvarEvento,
  salvarEventoAtivoId,
  salvarGeminiApiKey,
  salvarParticipante,
  salvarParticipantes,
} from './lib/storage';
import { AjustesView } from './components/AjustesView';
import { DespesasView } from './components/DespesasView';
import { EventsModal } from './components/EventsModal';
import { ModalDespesa } from './components/ModalDespesa';
import { Navbar, type TabType } from './components/Navbar';
import { PessoasView } from './components/PessoasView';
import { RelatoriosView } from './components/RelatoriosView';
import { ResumoView } from './components/ResumoView';
import { ScanCupomView } from './components/ScanCupomView';

export function App() {
  const [inicializando, setInicializando] = useState(true);
  const [tabAtiva, setTabAtiva] = useState<TabType>('resumo');
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [eventoAtivoId, setEventoAtivoId] = useState<string | null>(null);
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [adiantamentos, setAdiantamentos] = useState<Adiantamento[]>([]);
  const [geminiApiKey, setGeminiApiKey] = useState(() => lerGeminiApiKey());
  const [somenteSessaoApiKey, setSomenteSessaoApiKey] = useState(() =>
    isGeminiApiKeySomenteSessao()
  );
  const requestIdRef = useRef(0);

  const [modalEventosAberto, setModalEventosAberto] = useState(false);
  const [modalDespesaAberto, setModalDespesaAberto] = useState(false);
  const [despesaEditando, setDespesaEditando] = useState<Despesa | null>(null);

  const eventoAtivo = useMemo(
    () => eventos.find((e) => e.id === eventoAtivoId) ?? null,
    [eventos, eventoAtivoId]
  );

  const resumo = useMemo(
    () => calcularResumoEvento(participantes, despesas, adiantamentos),
    [participantes, despesas, adiantamentos]
  );

  const recarregarEvento = useCallback(async (id: string | null) => {
    const reqId = ++requestIdRef.current;
    const lista = await listarEventos();
    if (reqId !== requestIdRef.current) return;
    setEventos(lista);

    const alvo = id && lista.some((e) => e.id === id) ? id : lista[0]?.id ?? null;
    setEventoAtivoId(alvo);
    salvarEventoAtivoId(alvo);

    if (alvo) {
      const dados = await carregarDadosEvento(alvo);
      if (reqId !== requestIdRef.current) return;
      setParticipantes(dados.participantes);
      setDespesas(dados.despesas);
      setAdiantamentos(dados.adiantamentos);
    } else {
      setParticipantes([]);
      setDespesas([]);
      setAdiantamentos([]);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const salvo = lerEventoAtivoId();
      await recarregarEvento(salvo);
      setInicializando(false);
    })();
  }, [recarregarEvento]);

  const handleSelecionarEvento = async (id: string) => {
    const reqId = ++requestIdRef.current;
    setEventoAtivoId(id);
    salvarEventoAtivoId(id);
    const dados = await carregarDadosEvento(id);
    if (reqId !== requestIdRef.current) return;
    setParticipantes(dados.participantes);
    setDespesas(dados.despesas);
    setAdiantamentos(dados.adiantamentos);
    setTabAtiva('resumo');
  };

  const handleSalvarEvento = async (ev: Evento) => {
    await salvarEvento(ev);
    await recarregarEvento(ev.id);
  };

  const handleExcluirEvento = async (id: string) => {
    await excluirEvento(id);
    const proximo = eventoAtivoId === id ? null : eventoAtivoId;
    await recarregarEvento(proximo);
  };

  const handleToggleStatusEvento = async () => {
    if (!eventoAtivo) return;
    const atualizado: Evento = {
      ...eventoAtivo,
      status: eventoAtivo.status === 'encerrado' ? 'ativo' : 'encerrado',
      updated_at: new Date().toISOString(),
    };
    await salvarEvento(atualizado);
    await recarregarEvento(atualizado.id);
  };

  const handleImportarEvento = async (
    pacote: PacoteEventoJson,
    modo: 'substituir' | 'copia'
  ) => {
    const importado = await importarPacoteEvento(pacote, modo);
    await recarregarEvento(importado.id);
    setTabAtiva('resumo');
  };

  const handleSalvarParticipante = async (p: Participante) => {
    await salvarParticipante(p);
    await recarregarEvento(p.evento_id);
  };

  const handleSalvarParticipantes = async (lista: Participante[]) => {
    if (lista.length === 0) return;
    await salvarParticipantes(lista);
    await recarregarEvento(lista[0].evento_id);
  };

  const handleExcluirParticipante = async (id: string) => {
    if (!eventoAtivo) return;
    await excluirParticipante(id, eventoAtivo.id);
    await recarregarEvento(eventoAtivo.id);
  };

  const handleSalvarDespesa = async (d: Despesa) => {
    await salvarDespesa(d);
    await recarregarEvento(d.evento_id);
  };

  const handleMarcarDespesaPaga = async (d: Despesa, removerParciais: boolean = false) => {
    if (removerParciais) {
      const vinculados = adiantamentos.filter((a) => a.despesa_id === d.id);
      for (const ad of vinculados) {
        await excluirAdiantamento(ad.id, d.evento_id);
      }
    }
    await salvarDespesa({
      ...d,
      status: 'paga',
      updated_at: new Date().toISOString(),
    });
    await recarregarEvento(d.evento_id);
  };

  const handleTogglePagamentoParcial = async (
    despesa: Despesa,
    participanteId: string,
    valor: number,
    destinoId: string,
    jaPago: boolean,
    adiantamentoExistente?: Adiantamento
  ) => {
    if (jaPago && adiantamentoExistente) {
      await excluirAdiantamento(adiantamentoExistente.id, despesa.evento_id);
      await recarregarEvento(despesa.evento_id);
      return;
    }

    if (!destinoId || valor <= 0) return;

    // Evita duplicidade caso o usuário dê duplo clique no toggle
    const jaExiste = adiantamentos.some(
      (a) =>
        a.despesa_id === despesa.id &&
        a.origem_id === participanteId &&
        a.status !== 'previsto'
    );
    if (jaExiste) return;

    await salvarAdiantamentos([
      {
        id: gerarId(),
        evento_id: despesa.evento_id,
        origem_id: participanteId,
        destino_id: destinoId,
        valor,
        data: obterDataLocalHoje(),
        forma_pagamento: 'PIX',
        observacoes: `Ref.: ${despesa.estabelecimento}`,
        despesa_id: despesa.id,
        created_at: new Date().toISOString(),
      },
    ]);
    await recarregarEvento(despesa.evento_id);
  };

  const handleExcluirDespesa = async (id: string) => {
    if (!eventoAtivo) return;
    await excluirDespesa(id, eventoAtivo.id);
    await recarregarEvento(eventoAtivo.id);
  };

  const handleSalvarAdiantamentos = async (lista: Adiantamento[]) => {
    if (lista.length === 0) return;
    await salvarAdiantamentos(lista);
    await recarregarEvento(lista[0].evento_id);
  };

  const handleExcluirAdiantamento = async (id: string) => {
    if (!eventoAtivo) return;
    await excluirAdiantamento(id, eventoAtivo.id);
    await recarregarEvento(eventoAtivo.id);
  };

  const handleSalvarApiKey = (chave: string, somenteSessao: boolean = false) => {
    const limpa = chave.trim();
    salvarGeminiApiKey(limpa, somenteSessao);
    setGeminiApiKey(limpa);
    setSomenteSessaoApiKey(limpa ? somenteSessao : false);
  };

  const handleLimparTodosDados = async () => {
    await limparTodosDadosLocais(true);
    setGeminiApiKey('');
    setSomenteSessaoApiKey(false);
    await recarregarEvento(null);
  };

  if (inicializando) {
    return (
      <div className="min-h-screen bg-[#080d14] flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
      </div>
    );
  }

  const encerrado = eventoAtivo?.status === 'encerrado';

  return (
    <div className="min-h-screen bg-[#080d14] text-slate-100 pb-24 md:pb-10 print:min-h-0 print:bg-white print:text-black print:pb-0">
      <Navbar
        tabAtiva={tabAtiva}
        setTabAtiva={setTabAtiva}
        eventoAtivo={eventoAtivo}
        onAbrirEventos={() => setModalEventosAberto(true)}
      />

      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-5">
        {tabAtiva === 'ajustes' ? (
          <AjustesView
            geminiApiKey={geminiApiKey}
            somenteSessaoApiKey={somenteSessaoApiKey}
            onSalvarApiKey={handleSalvarApiKey}
            onBackupRestaurado={() => recarregarEvento(eventoAtivoId)}
            onLimparTodosDados={handleLimparTodosDados}
          />
        ) : !eventoAtivo ? (
          <div className="max-w-md mx-auto mt-12 rounded-3xl bg-[#0c131f] border border-slate-800 p-7 text-center space-y-4 shadow-xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-cyan-600 via-emerald-600 to-teal-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <CalendarPlus className="w-7 h-7 text-white" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-extrabold text-white">Bem-vindo ao Rateio</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Crie seu primeiro evento (jantar, festa ou viagem) para cadastrar pessoas, adiantamentos, despesas e ler cupons fiscais diretamente no celular.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalEventosAberto(true)}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 text-white font-bold text-sm shadow-lg shadow-cyan-600/20"
            >
              Criar ou importar evento
            </button>
          </div>
        ) : tabAtiva === 'resumo' ? (
          <ResumoView
            evento={eventoAtivo}
            participantes={participantes}
            despesas={despesas}
            adiantamentos={adiantamentos}
            resumo={resumo}
            onToggleStatus={handleToggleStatusEvento}
            onIrParaPessoas={() => setTabAtiva('pessoas')}
            onIrParaDespesas={() => setTabAtiva('despesas')}
          />
        ) : tabAtiva === 'despesas' ? (
          <DespesasView
            participantes={participantes}
            despesas={despesas}
            adiantamentos={adiantamentos}
            encerrado={encerrado}
            onNovaDespesa={() => {
              setDespesaEditando(null);
              setModalDespesaAberto(true);
            }}
            onEditarDespesa={(d) => {
              setDespesaEditando(d);
              setModalDespesaAberto(true);
            }}
            onMarcarDespesaPaga={handleMarcarDespesaPaga}
            onTogglePagamentoParcial={handleTogglePagamentoParcial}
            onExcluirDespesa={handleExcluirDespesa}
            onIrParaScan={() => setTabAtiva('scan')}
          />
        ) : tabAtiva === 'scan' ? (
          <ScanCupomView
            eventoId={eventoAtivo.id}
            participantes={participantes}
            encerrado={encerrado}
            geminiApiKey={geminiApiKey}
            onIrParaAjustes={() => setTabAtiva('ajustes')}
            onIrParaPessoas={() => setTabAtiva('pessoas')}
            onSalvarDespesa={handleSalvarDespesa}
            onConcluido={() => setTabAtiva('despesas')}
          />
        ) : tabAtiva === 'relatorios' ? (
          <RelatoriosView
            evento={eventoAtivo}
            participantes={participantes}
            despesas={despesas}
            adiantamentos={adiantamentos}
            resumo={resumo}
          />
        ) : (
          <PessoasView
            eventoId={eventoAtivo.id}
            participantes={participantes}
            despesas={despesas}
            adiantamentos={adiantamentos}
            encerrado={encerrado}
            onSalvarParticipante={handleSalvarParticipante}
            onSalvarParticipantes={handleSalvarParticipantes}
            onExcluirParticipante={handleExcluirParticipante}
            onSalvarAdiantamentos={handleSalvarAdiantamentos}
            onExcluirAdiantamento={handleExcluirAdiantamento}
          />
        )}
      </main>

      <EventsModal
        aberto={modalEventosAberto}
        onFechar={() => setModalEventosAberto(false)}
        eventos={eventos}
        eventoAtivoId={eventoAtivoId}
        onSelecionar={handleSelecionarEvento}
        onSalvarEvento={handleSalvarEvento}
        onExcluirEvento={handleExcluirEvento}
        onImportarEvento={handleImportarEvento}
      />

      {modalDespesaAberto && eventoAtivo && (
        <ModalDespesa
          eventoId={eventoAtivo.id}
          participantes={participantes}
          despesaInicial={despesaEditando}
          onSalvar={handleSalvarDespesa}
          onFechar={() => {
            setModalDespesaAberto(false);
            setDespesaEditando(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
