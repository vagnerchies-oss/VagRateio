import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ComprovanteViewerModal } from '../ComprovanteViewerModal';

vi.mock('../../lib/pdf-to-image', () => ({
  renderizarPdfComoImagens: vi.fn().mockResolvedValue(['data:image/jpeg;base64,/9j/4AAQ']),
  limparCacheImagensPdf: vi.fn(),
}));

describe('ComprovanteViewerModal — segurança de anexos', () => {
  it('bloqueia URL externa ou data:image/svg+xml sem renderizar <img>, <object> ou botão de download', () => {
    const { container } = render(
      <ComprovanteViewerModal
        src="https://evil.example/tracker.png"
        titulo="Comprovante suspeito"
        onFechar={() => {}}
      />
    );

    expect(screen.getByText(/Formato de comprovante inválido/i)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('object')).toBeNull();
    expect(screen.queryByRole('button', { name: /Baixar/i })).toBeNull();
  });

  it('usa PdfPreviewImages (sem <object>) para PDF válido em base64', async () => {
    const { container } = render(
      <ComprovanteViewerModal
        src="data:application/pdf;base64,JVBERi0xLjQK"
        titulo="Recibo PDF"
        nomeArquivo="recibo.pdf"
        onFechar={() => {}}
      />
    );

    expect(container.querySelector('object')).toBeNull();
    expect(screen.getByRole('button', { name: /Baixar/i })).toBeInTheDocument();
    expect(await screen.findByAltText(/Recibo PDF \(página 1\)/i)).toBeInTheDocument();
  });
});
