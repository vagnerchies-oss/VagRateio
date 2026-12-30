import { Download, FileText, X } from 'lucide-react';
import { baixarComprovanteDataUrl, isPdfDataUrl } from '../lib/image';

interface ComprovanteViewerModalProps {
  src: string;
  titulo: string;
  nomeArquivo?: string;
  onFechar: () => void;
}

export function ComprovanteViewerModal({
  src,
  titulo,
  nomeArquivo,
  onFechar,
}: ComprovanteViewerModalProps) {
  const ehPdf = isPdfDataUrl(src);

  return (
    <div
      onClick={onFechar}
      className="fixed inset-0 z-[80] bg-black/90 flex flex-col items-center justify-center p-4 gap-3 print:hidden"
    >
      <div
        className="w-full max-w-3xl flex items-center justify-between gap-2 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2">
          {ehPdf && <FileText className="w-4 h-4 text-rose-400 shrink-0" />}
          <span className="text-sm font-semibold truncate">{titulo}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => baixarComprovanteDataUrl(src, nomeArquivo)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Baixar
          </button>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar comprovante"
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {ehPdf ? (
        <div
          className="w-full max-w-3xl h-[80vh] rounded-xl overflow-hidden border border-slate-700 bg-white flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          <object data={src} type="application/pdf" className="w-full h-full">
            <div className="p-8 text-center space-y-3 text-slate-800">
              <FileText className="w-10 h-10 mx-auto text-slate-500" />
              <p className="text-sm font-semibold">
                Pré-visualização de PDF não suportada neste navegador.
              </p>
              <button
                type="button"
                onClick={() => baixarComprovanteDataUrl(src, nomeArquivo)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" /> Baixar {nomeArquivo || 'comprovante.pdf'}
              </button>
            </div>
          </object>
        </div>
      ) : (
        <img
          src={src}
          alt={`Comprovante ${titulo}`}
          className="max-w-full max-h-[85vh] object-contain rounded-lg"
          onClick={(e) => e.stopPropagation()}
        />
      )}
    </div>
  );
}
