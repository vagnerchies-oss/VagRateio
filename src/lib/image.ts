/**
 * Verifica se um DataURL representa um arquivo PDF.
 */
export function isPdfDataUrl(dataUrl?: string | null): boolean {
  if (!dataUrl) return false;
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
      img.onerror = () => resolve(dataUrlOriginal);
      img.onload = () => {
        try {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (!width || !height) {
            resolve(dataUrlOriginal);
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
            resolve(dataUrlOriginal);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const compactada = canvas.toDataURL('image/jpeg', qualidade);
          resolve(compactada || dataUrlOriginal);
        } catch {
          resolve(dataUrlOriginal);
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
  const ehPdf =
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const ehImagem =
    /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) ||
    /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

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
