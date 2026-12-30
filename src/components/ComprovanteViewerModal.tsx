import { Download, FileText, X } from 'lucide-react';
import { baixarComprovanteDataUrl, ehDataUrlComprovanteValida, isPdfDataUrl } from '../lib/image';
import { PdfPreviewImages } from './PdfPreviewImages';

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
  const urlValida = ehDataUrlComprovanteValida(src);
  const ehPdf = urlValida && isPdfDataUrl(src);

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
          {urlValida && (
            <button
              type="button"
              onClick={() => baixarComprovanteDataUrl(src, nomeArquivo)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Baixar
            </button>
          )}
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

      {!urlValida ? (
        <div
          className="w-full max-w-md rounded-xl border border-rose-500/40 bg-slate-900 p-6 text-center text-rose-300 text-sm"
          onClick={(e) => e.stopPropagation()}
        >
          Formato de comprovante inválido ou não permitido.
        </div>
      ) : ehPdf ? (
        <div
          className="w-full max-w-3xl max-h-[82vh] overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <PdfPreviewImages
            dataUrl={src}
            nomeArquivo={nomeArquivo || 'comprovante.pdf'}
            altPrefix={titulo}
            maxClassName="max-h-none"
          />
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
