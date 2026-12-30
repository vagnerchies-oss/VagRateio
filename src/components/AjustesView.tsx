import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportarBackupCompletoJson,
  MAX_IMPORT_BACKUP_JSON_BYTES,
  validarBackupCompletoJson,
} from '../lib/exporters';
import { testarChaveGemini } from '../lib/gemini-ocr';
import {
  listarTodosDados,
  restaurarBackupCompleto,
  usandoChaveGeminiDeAmbiente,
} from '../lib/storage';

interface AjustesViewProps {
  geminiApiKey: string;
  somenteSessaoApiKey?: boolean;
  onSalvarApiKey: (chave: string, somenteSessao?: boolean) => void;
  onBackupRestaurado: () => Promise<void>;
  onLimparTodosDados?: () => Promise<void>;
}

export function AjustesView({
  geminiApiKey,
  somenteSessaoApiKey = false,
  onSalvarApiKey,
  onBackupRestaurado,
  onLimparTodosDados,
}: AjustesViewProps) {
  const [inputKey, setInputKey] = useState(geminiApiKey);
  const [apenasSessao, setApenasSessao] = useState(somenteSessaoApiKey);
  const [mostrarKey, setMostrarKey] = useState(false);
  const [statusKey, setStatusKey] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testando, setTestando] = useState(false);
  const [statusBackup, setStatusBackup] = useState<{ ok: boolean; msg: string } | null>(null);
  const [limpandoDados, setLimpandoDados] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSalvar = () => {
    onSalvarApiKey(inputKey, apenasSessao);
    setStatusKey({
      ok: true,
      msg: inputKey.trim()
        ? apenasSessao
          ? 'Chave salva apenas nesta sessão do navegador.'
          : 'Chave salva localmente neste aparelho.'
        : 'Chave removida deste aparelho.',
    });
  };

  const handleTestar = async () => {
    setTestando(true);
    setStatusKey(null);
    const res = await testarChaveGemini(inputKey);
    setStatusKey({ ok: res.ok, msg: res.mensagem });
    setTestando(false);
  };

  const handleExportarBackup = async () => {
    const dados = await listarTodosDados();
    exportarBackupCompletoJson(dados);
    setStatusBackup({
      ok: true,
      msg: `Backup gerado com ${dados.eventos.length} evento(s).`,
    });
  };

  const handleImportarBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusBackup(null);
    if (file.size > MAX_IMPORT_BACKUP_JSON_BYTES) {
      setStatusBackup({
        ok: false,
        msg: 'Arquivo de backup muito grande (limite de 80 MB).',
      });
      e.target.value = '';
      return;
    }
    try {
      const texto = await file.text();
      const raw = JSON.parse(texto) as unknown;
      const pacote = validarBackupCompletoJson(raw);
      const confirmar = window.confirm(
        `Restaurar backup com ${pacote.eventos.length} evento(s)? Eventos com o mesmo ID serão sobrescritos.`
      );
      if (!confirmar) return;
      await restaurarBackupCompleto(pacote);
      await onBackupRestaurado();
      setStatusBackup({
        ok: true,
        msg: `Backup restaurado: ${pacote.eventos.length} evento(s).`,
      });
    } catch (err) {
      setStatusBackup({
        ok: false,
        msg: err instanceof Error ? err.message : 'Falha ao restaurar backup.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleApagarTodosDados = async () => {
    if (!onLimparTodosDados || limpandoDados) return;
    const confirmar = window.confirm(
      'Isso apagará TODOS os eventos, participantes, chaves Pix, despesas, adiantamentos e a chave Gemini deste navegador. Deseja continuar?'
    );
    if (!confirmar) return;
    setLimpandoDados(true);
    try {
      await onLimparTodosDados();
      setInputKey('');
      setApenasSessao(false);
      setStatusKey(null);
      setStatusBackup({
        ok: true,
        msg: 'Todos os dados locais foram apagados deste aparelho.',
      });
    } catch (err) {
      setStatusBackup({
        ok: false,
        msg: err instanceof Error ? err.message : 'Erro ao apagar dados locais.',
      });
    } finally {
      setLimpandoDados(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-white">Ajustes</h2>
        <p className="text-xs text-slate-400">
          Configurações salvas exclusivamente no seu celular (sem nuvem).
        </p>
      </div>

      {/* Chave Gemini */}
      <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <KeyRound className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Chave da API Google Gemini (Cupom IA)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Crie gratuitamente no Google AI Studio. Ela fica gravada apenas neste navegador e{' '}
              <strong className="text-slate-200">nunca</strong> é incluída ao exportar um evento em JSON.
            </p>
          </div>
        </div>

        <div className="relative">
          <input
            type={mostrarKey ? 'text' : 'password'}
            value={inputKey}
            onChange={(e) => setInputKey(e.target.value)}
            placeholder="AIzaSy..."
            autoComplete="off"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 pl-3 pr-10 py-2.5 text-sm font-mono text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setMostrarKey((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            aria-label="Mostrar ou ocultar chave"
          >
            {mostrarKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={apenasSessao}
            onChange={(e) => setApenasSessao(e.target.checked)}
            className="rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
          />
          Salvar apenas nesta sessão (recomendado em aparelhos compartilhados)
        </label>

        {usandoChaveGeminiDeAmbiente() && (
          <p className="text-[11px] text-cyan-300">
            Usando chave de ambiente local (<code>.env.local</code>) para leitura de cupons em modo de desenvolvimento.
          </p>
        )}

        {statusKey && (
          <p className={`text-xs ${statusKey.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {statusKey.msg}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSalvar}
            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold"
          >
            Salvar chave
          </button>
          <button
            type="button"
            onClick={handleTestar}
            disabled={testando || !inputKey.trim()}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold"
          >
            {testando ? 'Testando...' : 'Testar chave'}
          </button>
          {geminiApiKey && (
            <button
              type="button"
              onClick={() => {
                setInputKey('');
                setApenasSessao(false);
                onSalvarApiKey('');
                setStatusKey({ ok: true, msg: 'Chave removida.' });
              }}
              className="px-3 py-2 rounded-xl bg-rose-950/40 border border-rose-800/40 text-rose-300 text-xs font-medium flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Limpar
            </button>
          )}
        </div>
      </section>

      {/* Backup Completo */}
      <section className="rounded-2xl bg-[#0c131f] border border-slate-800/80 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <Database className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-white">Backup Completo (Todos os Eventos)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Exporte todos os eventos do IndexedDB para restaurar em outro celular ou guardar uma cópia de segurança.
            </p>
          </div>
        </div>

        {statusBackup && (
          <div
            className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
              statusBackup.ok
                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-300 border border-rose-500/20'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {statusBackup.msg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExportarBackup}
            className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-cyan-400" /> Exportar Backup (.json)
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 text-emerald-400" /> Restaurar Backup (.json)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportarBackup}
          />
        </div>
      </section>

      {/* Privacidade */}
      <section className="rounded-2xl bg-slate-900/60 border border-slate-800/70 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Todos os dados de eventos, participantes, despesas, adiantamentos e comprovantes (imagens/PDFs) ficam armazenados localmente no IndexedDB do seu aparelho. Sem servidor próprio.
          </p>
        </div>
        {onLimparTodosDados && (
          <button
            type="button"
            disabled={limpandoDados}
            onClick={handleApagarTodosDados}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/40 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {limpandoDados ? 'Apagando...' : 'Apagar todos os dados locais'}
          </button>
        )}
      </section>
      {/* Versão do software */}
      <section className="rounded-2xl bg-slate-900/40 border border-slate-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <Info className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="font-semibold">RateioDeDespesas</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-300 font-semibold">
            v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'}
          </span>
          <span>
            Build {typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : 'dev'}
          </span>
        </div>
      </section>
    </div>
  );
}
