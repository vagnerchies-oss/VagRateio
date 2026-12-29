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
