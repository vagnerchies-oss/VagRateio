import {
  BarChart3,
  Camera,
  ChevronDown,
  LayoutDashboard,
  Lock,
  ReceiptText,
  Settings,
  Users,
} from 'lucide-react';
import type { Evento } from '../types';

export type TabType = 'resumo' | 'despesas' | 'scan' | 'pessoas' | 'relatorios' | 'ajustes';

interface NavbarProps {
  tabAtiva: TabType;
  setTabAtiva: (tab: TabType) => void;
  eventoAtivo: Evento | null;
  onAbrirEventos: () => void;
}

export function Navbar({
  tabAtiva,
  setTabAtiva,
  eventoAtivo,
  onAbrirEventos,
}: NavbarProps) {
  return (
    <>
      {/* Topbar compacta */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-800/70 bg-[#0c131f]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onAbrirEventos}
            className="flex items-center gap-2 min-w-0 max-w-[65%] md:max-w-xs px-2 py-1.5 -ml-2 rounded-xl hover:bg-slate-800/60 transition-colors text-left"
          >
            <div className="w-8 h-8 shrink-0 rounded-lg bg-gradient-to-tr from-cyan-600 via-emerald-600 to-teal-500 flex items-center justify-center shadow-md shadow-cyan-500/20 text-white font-extrabold text-xs tracking-tight border border-cyan-400/30">
              R$
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-white truncate">
                  {eventoAtivo ? eventoAtivo.nome : 'RateioDeDespesas'}
                </span>
                {eventoAtivo?.status === 'encerrado' && (
                  <Lock className="w-3 h-3 shrink-0 text-amber-400" aria-label="Evento encerrado" />
                )}
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                {eventoAtivo ? 'Toque para trocar de evento' : 'Crie ou importe um evento'}
              </p>
            </div>
          </button>

          {/* Navegação Desktop */}
          <nav className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTabAtiva('resumo')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'resumo'
                  ? 'bg-slate-800/90 text-white border border-slate-700/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-cyan-400" />
              Resumo
            </button>
            <button
              type="button"
              onClick={() => setTabAtiva('despesas')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'despesas'
                  ? 'bg-slate-800/90 text-white border border-slate-700/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <ReceiptText className="w-3.5 h-3.5 text-sky-400" />
              Despesas
            </button>
            <button
              type="button"
              onClick={() => setTabAtiva('scan')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'scan'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-emerald-400" />
              Cupom
            </button>
            <button
              type="button"
              onClick={() => setTabAtiva('pessoas')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'pessoas'
                  ? 'bg-slate-800/90 text-white border border-slate-700/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-teal-400" />
              Pessoas
            </button>
            <button
              type="button"
              onClick={() => setTabAtiva('relatorios')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'relatorios'
                  ? 'bg-slate-800/90 text-white border border-slate-700/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 text-indigo-400" />
              Relatórios
            </button>
            <button
              type="button"
              onClick={() => setTabAtiva('ajustes')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                tabAtiva === 'ajustes'
                  ? 'bg-slate-800/90 text-white border border-slate-700/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-amber-400" />
              Ajustes
            </button>
          </nav>

          {/* Atalho Ajustes no Mobile (evita barra poluída) */}
          <button
            type="button"
            onClick={() => setTabAtiva('ajustes')}
            aria-label="Ajustes"
            className={`md:hidden p-2 rounded-lg transition-colors ${
              tabAtiva === 'ajustes'
                ? 'bg-slate-800 text-amber-400'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Floating Island Dock Mobile */}
      <nav className="md:hidden fixed bottom-2.5 left-3 right-3 z-40 border border-slate-800/80 bg-[#0e1726]/92 backdrop-blur-xl px-2 py-1.5 rounded-2xl flex items-center justify-around shadow-2xl shadow-black/70 pb-safe">
        <button
          type="button"
          onClick={() => setTabAtiva('resumo')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[52px] py-1 px-2 rounded-xl transition-all ${
            tabAtiva === 'resumo' ? 'text-cyan-400 font-semibold' : 'text-slate-400'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">Resumo</span>
        </button>

        <button
          type="button"
          onClick={() => setTabAtiva('despesas')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[52px] py-1 px-2 rounded-xl transition-all ${
            tabAtiva === 'despesas' ? 'text-sky-400 font-semibold' : 'text-slate-400'
          }`}
        >
          <ReceiptText className="w-5 h-5" />
          <span className="text-[10px]">Despesas</span>
        </button>

        <button
          type="button"
          onClick={() => setTabAtiva('scan')}
          className="relative -top-3.5 flex flex-col items-center justify-center min-h-[44px] min-w-[52px]"
        >
          <div className="w-[52px] h-[52px] rounded-full bg-gradient-to-tr from-cyan-600 via-emerald-600 to-teal-500 text-white shadow-xl shadow-cyan-500/30 border-2 border-[#080d14] flex items-center justify-center active:scale-95 transition-transform">
            <Camera className="w-6 h-6" />
          </div>
          <span className="text-[10px] mt-0.5 text-cyan-400 font-medium">Cupom</span>
        </button>

        <button
          type="button"
          onClick={() => setTabAtiva('pessoas')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[52px] py-1 px-2 rounded-xl transition-all ${
            tabAtiva === 'pessoas' ? 'text-teal-400 font-semibold' : 'text-slate-400'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px]">Pessoas</span>
        </button>

        <button
          type="button"
          onClick={() => setTabAtiva('relatorios')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] min-w-[52px] py-1 px-2 rounded-xl transition-all ${
            tabAtiva === 'relatorios' ? 'text-indigo-400 font-semibold' : 'text-slate-400'
          }`}
        >
          <BarChart3 className="w-5 h-5" />
          <span className="text-[10px]">Relatórios</span>
        </button>
      </nav>
    </>
  );
}
