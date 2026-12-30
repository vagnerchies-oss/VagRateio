import React, { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Paperclip, Trash2 } from 'lucide-react';
import type { AnexoArquivo, TipoAnexo } from '../types';
import { isPdfDataUrl, processarComprovanteParaAuditoria } from '../lib/image';
import { gerarId } from '../lib/storage';
import { ComprovanteViewerModal } from './ComprovanteViewerModal';

interface AnexosEditorProps {
  anexos: AnexoArquivo[];
  onChange: (novos: AnexoArquivo[]) => void;
  tituloObjeto: string;
  tipoPadrao?: TipoAnexo;
  label?: string;
  corDestaque?: 'cyan' | 'teal';
}

export function AnexosEditor({
  anexos,
  onChange,
  tituloObjeto,
  tipoPadrao = 'comprovante_pix',
  label = 'Anexos (cupons, várias fotos ou comprovante PIX em imagem/PDF)',
  corDestaque = 'cyan',
}: AnexosEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const [processando, setProcessando] = useState(false);
  const [visualizando, setVisualizando] = useState<AnexoArquivo | null>(null);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setErro('');
    setProcessando(true);
    try {
      const adicionados: AnexoArquivo[] = [];
      for (const file of files) {
        const res = await processarComprovanteParaAuditoria(file);
        adicionados.push({
          id: gerarId(),
          data_url: res.dataUrl,
          nome: res.nome,
          tipo: tipoPadrao,
        });
      }
      onChange([...anexos, ...adicionados]);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao anexar arquivo.');
    } finally {
      setProcessando(false);
    }
  };

  const atualizarTipo = (id: string, tipo: TipoAnexo) => {
    onChange(anexos.map((a) => (a.id === id ? { ...a, tipo } : a)));
  };

  const removerAnexo = (id: string) => {
    onChange(anexos.filter((a) => a.id !== id));
  };

  const corIcone = corDestaque === 'teal' ? 'text-teal-400' : 'text-cyan-400';
  const corBorda = corDestaque === 'teal' ? 'border-teal-500/30' : 'border-cyan-500/30';

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-300">{label}</label>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void handleFiles(e)}
      />

      {anexos.length > 0 && (
        <div className="space-y-1.5">
          {anexos.map((anexo) => {
            const ehPdf = isPdfDataUrl(anexo.data_url);
            return (
              <div
                key={anexo.id}
                className={`rounded-xl bg-slate-950 border ${corBorda} px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs`}
              >
                <button
                  type="button"
                  onClick={() => setVisualizando(anexo)}
                  className={`min-w-0 flex-1 flex items-center gap-1.5 ${
                    corDestaque === 'teal' ? 'text-teal-300' : 'text-cyan-300'
                  } hover:underline text-left`}
                >
                  {ehPdf ? (
                    <FileText className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : (
                    <ImageIcon className={`w-3.5 h-3.5 ${corIcone} shrink-0`} />
                  )}
                  <span className="truncate">{anexo.nome}</span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    value={anexo.tipo}
                    onChange={(e) => atualizarTipo(anexo.id, e.target.value as TipoAnexo)}
                    aria-label={`Tipo de ${anexo.nome}`}
                    className="rounded-lg bg-slate-900 border border-slate-700 px-1.5 py-1 text-[10px] text-slate-200"
                  >
                    <option value="cupom">Cupom / Nota</option>
                    <option value="comprovante_pix">Comprovante PIX</option>
                    <option value="outro">Outro</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removerAnexo(anexo.id)}
                    aria-label={`Remover ${anexo.nome}`}
                    className="p-1 rounded-md text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {erro && <p className="text-[11px] text-rose-400">{erro}</p>}

      <button
        type="button"
        disabled={processando}
        onClick={() => inputRef.current?.click()}
        className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-dashed border-slate-700 text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5"
      >
        <Paperclip className={`w-3.5 h-3.5 ${corIcone}`} />
        {processando
          ? 'Processando arquivos...'
          : anexos.length > 0
          ? 'Adicionar mais fotos ou PDFs'
          : 'Anexar imagem(ns) ou PDF(s)'}
      </button>

      {visualizando && (
        <ComprovanteViewerModal
          src={visualizando.data_url}
          titulo={tituloObjeto}
          nomeArquivo={visualizando.nome}
          onFechar={() => setVisualizando(null)}
        />
      )}
    </div>
  );
}
