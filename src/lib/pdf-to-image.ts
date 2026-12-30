import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ehDataUrlComprovanteValida, isPdfDataUrl } from './image';

let workerConfigurado = false;
const cacheImagensPdf = new Map<string, string[]>();
const MAX_CACHE_ENTRADAS = 20;
const MAX_DIMENSAO_CANVAS = 1800;

export function limparCacheImagensPdf(): void {
  cacheImagensPdf.clear();
}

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

function hashFnv1a64(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if ((i & 1) === 0) {
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
    } else {
      h2 ^= c;
      h2 = Math.imul(h2, 0x01000193);
    }
  }
  return `${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
}

function chaveCache(dataUrl: string, scale: number, maxPaginas: number): string {
  return `${dataUrl.length}:${hashFnv1a64(dataUrl)}:${scale}:${maxPaginas}`;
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
  if (!ehDataUrlComprovanteValida(dataUrl) || !isPdfDataUrl(dataUrl)) return [];

  const chave = chaveCache(dataUrl, scale, maxPaginas);
  const emCache = cacheImagensPdf.get(chave);
  if (emCache) return emCache;

  let loadingTask: ReturnType<typeof getDocument> | null = null;
  try {
    garantirWorker();
    const bytes = dataUrlParaBytes(dataUrl);
    loadingTask = getDocument({
      data: bytes,
      useSystemFonts: true,
      disableFontFace: true,
      maxImageSize: 16_777_216,
    });
    const pdf = await loadingTask.promise;
    const total = Math.min(pdf.numPages, maxPaginas);
    const imagens: string[] = [];

    for (let num = 1; num <= total; num++) {
      const pagina = await pdf.getPage(num);
      const baseViewport = pagina.getViewport({ scale: 1 });
      const maxLadoBase = Math.max(1, baseViewport.width, baseViewport.height);
      const scaleSegura = Math.min(scale, MAX_DIMENSAO_CANVAS / maxLadoBase);
      const viewport = pagina.getViewport({ scale: scaleSegura });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        pagina.cleanup();
        continue;
      }

      try {
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));

        // Garante fundo branco puro (ótimo para impressão/PDF)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await pagina.render({ canvas, canvasContext: ctx, viewport }).promise;
        imagens.push(canvas.toDataURL('image/jpeg', qualidade));
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        pagina.cleanup();
      }
    }

    if (imagens.length > 0) {
      if (cacheImagensPdf.size >= MAX_CACHE_ENTRADAS) {
        const maisAntiga = cacheImagensPdf.keys().next().value;
        if (maisAntiga !== undefined) cacheImagensPdf.delete(maisAntiga);
      }
      cacheImagensPdf.set(chave, imagens);
    }
    return imagens;
  } catch {
    return [];
  } finally {
    if (loadingTask) {
      await loadingTask.destroy().catch(() => {});
    }
  }
}
