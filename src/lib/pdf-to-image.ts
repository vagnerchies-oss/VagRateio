import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let workerConfigurado = false;
const cacheImagensPdf = new Map<string, string[]>();

function garantirWorker(): void {
  if (workerConfigurado) return;
  GlobalWorkerOptions.workerSrc = workerSrc;
  workerConfigurado = true;
}

function dataUrlParaBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function chaveCache(dataUrl: string, scale: number, maxPaginas: number): string {
  return `${dataUrl.length}:${dataUrl.slice(-48)}:${scale}:${maxPaginas}`;
}

/**
 * Converte as páginas de um PDF em data URLs JPEG usando pdf.js (100% offline/local).
 * Retorna array vazio caso o ambiente não suporte canvas (ex.: testes) ou o PDF falhe ao abrir.
 */
export async function renderizarPdfComoImagens(
  dataUrl: string,
  opcoes: { scale?: number; maxPaginas?: number; qualidade?: number } = {}
): Promise<string[]> {
  const scale = opcoes.scale ?? 1.5;
  const maxPaginas = opcoes.maxPaginas ?? 6;
  const qualidade = opcoes.qualidade ?? 0.85;

  if (typeof document === 'undefined') return [];

  const chave = chaveCache(dataUrl, scale, maxPaginas);
  const emCache = cacheImagensPdf.get(chave);
  if (emCache) return emCache;

  try {
    garantirWorker();
    const bytes = dataUrlParaBytes(dataUrl);
    const loadingTask = getDocument({ data: bytes, useSystemFonts: true });
    const pdf = await loadingTask.promise;
    const total = Math.min(pdf.numPages, maxPaginas);
    const imagens: string[] = [];

    for (let num = 1; num <= total; num++) {
      const pagina = await pdf.getPage(num);
      const viewport = pagina.getViewport({ scale });
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));

      // Garante fundo branco puro (ótimo para impressão/PDF)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await pagina.render({ canvas, canvasContext: ctx, viewport }).promise;
      imagens.push(canvas.toDataURL('image/jpeg', qualidade));
      pagina.cleanup();
    }

    await loadingTask.destroy();
    if (imagens.length > 0) {
      cacheImagensPdf.set(chave, imagens);
    }
    return imagens;
  } catch {
    return [];
  }
}
