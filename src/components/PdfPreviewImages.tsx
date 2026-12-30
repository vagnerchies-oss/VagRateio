import { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { renderizarPdfComoImagens } from '../lib/pdf-to-image';

interface PdfPreviewImagesProps {
  dataUrl: string;
  nomeArquivo: string;
  altPrefix: string;
  maxClassName?: string;
}

export function PdfPreviewImages({
  dataUrl,
  nomeArquivo,
  altPrefix,
  maxClassName = 'max-h-80',
}: PdfPreviewImagesProps) {
  const [imagens, setImagens] = useState<string[] | null>(null);

  useEffect(() => {
    let ativo = true;
    setImagens(null);
    renderizarPdfComoImagens(dataUrl, { scale: 1.5, maxPaginas: 6, qualidade: 0.85 })
      .then((resultado) => {
        if (!ativo) return;
        setImagens(resultado);
      })
      .catch(() => {
        if (!ativo) return;
        setImagens([]);
      });
    return () => {
      ativo = false;
    };
  }, [dataUrl]);

  if (imagens === null) {
    return (
      <div className="py-6 flex flex-col items-center justify-center gap-2 text-slate-400 print:text-black">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400 print:hidden" />
        <span className="text-[11px]">Gerando imagem do PDF...</span>
      </div>
    );
  }

  if (imagens.length === 0) {
    return (
      <div className="py-6 flex flex-col items-center justify-center gap-2 text-slate-300 print:text-black">
        <FileText className="w-10 h-10 text-rose-400 print:text-black" />
        <span className="text-xs font-semibold truncate max-w-full">{nomeArquivo}</span>
        <span className="text-[10px] text-cyan-300 print:hidden">
          Toque para visualizar ou baixar
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2 w-full">
      {imagens.map((imgSrc, idx) => (
        <div key={`${nomeArquivo}-p${idx + 1}`} className="relative bg-white rounded overflow-hidden">
          <img
            src={imgSrc}
            alt={`${altPrefix} (página ${idx + 1})`}
            className={`w-full ${maxClassName} object-contain mx-auto bg-white`}
          />
          {imagens.length > 1 && (
            <span className="block text-center text-[10px] text-slate-400 py-0.5 bg-slate-950 print:bg-white print:text-black">
              Página {idx + 1} de {imagens.length}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
