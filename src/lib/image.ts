import type { Adiantamento, AnexoArquivo, Despesa, TipoAnexo } from '../types';

/**
 * Verifica se um DataURL representa um arquivo PDF.
 */
export function isPdfDataUrl(dataUrl?: string | null): boolean {
  if (typeof dataUrl !== 'string' || !dataUrl) return false;
  return dataUrl.startsWith('data:application/pdf');
}

/**
 * Compacta uma foto de nota/cupom fiscal em JPEG para armazenamento local (auditoria)
 * mantendo boa legibilidade de texto e tamanho reduzido (~80–200 KB).
 */
export function compactarImagemParaAuditoria(
  file: File,
  maxDim = 1200,
  qualidade = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const dataUrlOriginal = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrlOriginal) {
        reject(new Error('Imagem vazia ou inválida.'));
        return;
      }

      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(dataUrlOriginal);
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada.'));
      img.onload = () => {
        try {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (!width || !height) {
            reject(new Error('Dimensões inválidas na imagem selecionada.'));
            return;
          }
          if (width * height > 50_000_000) {
            reject(new Error('Resolução da imagem excede o limite suportado (50 MP).'));
            return;
          }

          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Não foi possível processar a imagem no navegador.'));
            return;
          }
          try {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const compactada = canvas.toDataURL('image/jpeg', qualidade);
            if (!compactada) {
              reject(new Error('Falha ao compactar a imagem selecionada.'));
              return;
            }
            resolve(compactada);
          } finally {
            canvas.width = 0;
            canvas.height = 0;
          }
        } catch {
          reject(new Error('Falha ao compactar a imagem selecionada.'));
        }
      };
      img.src = dataUrlOriginal;
    };
    reader.readAsDataURL(file);
  });
}

function lerArquivoComoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Arquivo vazio ou inválido.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

const DATA_URL_COMPROVANTE_REGEX =
  /^data:(image\/(jpeg|png|webp|heic|heif)|application\/pdf);base64,[A-Za-z0-9+/=\s]+$/i;
const MAX_DATA_URL_COMPROVANTE_CHARS = 7 * 1024 * 1024;

export function ehDataUrlComprovanteValida(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length > 0 &&
    valor.length <= MAX_DATA_URL_COMPROVANTE_CHARS &&
    DATA_URL_COMPROVANTE_REGEX.test(valor)
  );
}

export interface ComprovanteProcessado {
  dataUrl: string;
  nome: string;
  ehPdf: boolean;
}

/**
 * Valida e prepara um comprovante (imagem ou PDF) para armazenamento local em IndexedDB.
 * - Imagens: até 12 MB originais, compactadas em JPEG (~80–200 KB).
 * - PDFs: até 5 MB, armazenados como DataURL.
 */
export async function processarComprovanteParaAuditoria(
  file: File
): Promise<ComprovanteProcessado> {
  const mimePdf = file.type === 'application/pdf';
  const extPdf = /\.pdf$/i.test(file.name);
  const ehPdf = (file.type ? mimePdf : extPdf) && extPdf;

  const mimeImagem = /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type);
  const extImagem = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
  const ehImagem = (file.type ? mimeImagem : extImagem) && extImagem;

  if (!ehPdf && !ehImagem) {
    throw new Error('Envie uma imagem (JPEG, PNG, WEBP, HEIC) ou um arquivo PDF.');
  }

  if (ehPdf) {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('PDF muito grande. Limite de 5 MB para arquivamento local.');
    }
    const rawDataUrl = await lerArquivoComoDataUrl(file);
    const dataUrl = rawDataUrl.startsWith('data:application/pdf')
      ? rawDataUrl
      : rawDataUrl.replace(/^data:[^;]*;/, 'data:application/pdf;');
    return { dataUrl, nome: file.name || 'comprovante.pdf', ehPdf: true };
  }

  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Imagem muito grande. Limite de 12 MB.');
  }
  const dataUrl = await compactarImagemParaAuditoria(file);
  return { dataUrl, nome: file.name || 'comprovante.jpg', ehPdf: false };
}

/**
 * Dispara o download de um comprovante (imagem ou PDF) salvo como DataURL.
 */
export function baixarComprovanteDataUrl(dataUrl: string, nomeSugerido?: string): void {
  if (!ehDataUrlComprovanteValida(dataUrl)) {
    throw new Error('Formato de comprovante inválido para download.');
  }
  const ehPdf = isPdfDataUrl(dataUrl);
  const nomeFinal =
    nomeSugerido?.trim() || (ehPdf ? 'comprovante.pdf' : 'comprovante.jpg');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = nomeFinal;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function labelTipoAnexo(tipo: TipoAnexo): string {
  if (tipo === 'cupom') return 'Cupom / Nota';
  if (tipo === 'comprovante_pix') return 'Comprovante PIX';
  return 'Anexo';
}

/**
 * Retorna todos os anexos de uma despesa (suportando múltiplos anexos e o campo legado único).
 */
export function obterAnexosDespesa(d: Pick<Despesa, 'id' | 'origem' | 'anexos' | 'foto_comprovante' | 'comprovante_nome'>): AnexoArquivo[] {
  if (d.anexos && d.anexos.length > 0) return d.anexos;
  if (d.foto_comprovante) {
    return [
      {
        id: `legacy-${d.id}`,
        data_url: d.foto_comprovante,
        nome:
          d.comprovante_nome ||
          (isPdfDataUrl(d.foto_comprovante) ? 'comprovante.pdf' : 'comprovante.jpg'),
        tipo: d.origem === 'cupom_ia' ? 'cupom' : 'comprovante_pix',
      },
    ];
  }
  return [];
}

/**
 * Retorna todos os anexos de um adiantamento (suportando múltiplos anexos e o campo legado único).
 */
export function obterAnexosAdiantamento(a: Pick<Adiantamento, 'id' | 'anexos' | 'comprovante' | 'comprovante_nome'>): AnexoArquivo[] {
  if (a.anexos && a.anexos.length > 0) return a.anexos;
  if (a.comprovante) {
    return [
      {
        id: `legacy-${a.id}`,
        data_url: a.comprovante,
        nome:
          a.comprovante_nome ||
          (isPdfDataUrl(a.comprovante) ? 'comprovante-pix.pdf' : 'comprovante-pix.jpg'),
        tipo: 'comprovante_pix',
      },
    ];
  }
  return [];
}
