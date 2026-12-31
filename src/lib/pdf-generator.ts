import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PDFDocument, PDFName } from 'pdf-lib';
import type { Adiantamento, Despesa, Evento, Participante, ResumoEvento } from '../types';
import { formatarDataBR, formatarPeriodoEvento, obterDataLocalHoje } from './date';
import {
  ehDataUrlComprovanteValida,
  isPdfDataUrl,
  labelTipoAnexo,
  obterAnexosAdiantamento,
  obterAnexosDespesa,
} from './image';
import { renderizarPdfComoImagens } from './pdf-to-image';
import { formatarBRL } from './money';
import {
  agruparItensPorCategoria,
  montarDetalheDespesasPendentes,
  montarRelatorioAdiantamentos,
  montarRelatorioPendentes,
  montarRelatorioPorPessoa,
} from './reports';

export type TipoRelatorioPdf =
  | 'geral'
  | 'categorias'
  | 'pessoas'
  | 'adiantamentos'
  | 'pendentes'
  | 'comprovantes';

const TITULOS_PDF: Record<TipoRelatorioPdf, string> = {
  geral: 'Relatório Geral do Evento',
  categorias: 'Gastos por Categoria e Item',
  pessoas: 'Detalhamento por Pessoa',
  adiantamentos: 'Relatório de Adiantamentos',
  pendentes: 'Despesas Pendentes',
  comprovantes: 'Auditoria de Comprovantes e Notas',
};

function slugify(texto: string): string {
  return (
    texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'evento'
  );
}

function getLastY(doc: jsPDF, fallback: number): number {
  const withAuto = doc as jsPDF & { lastAutoTable?: { finalY: number } };
  return withAuto.lastAutoTable?.finalY ?? fallback;
}

const ESTILO_TABELA_PB = {
  theme: 'plain' as const,
  styles: {
    font: 'helvetica',
    fontSize: 8,
    textColor: [0, 0, 0] as [number, number, number],
    fillColor: [255, 255, 255] as [number, number, number],
    cellPadding: { top: 1.4, right: 2, bottom: 1.4, left: 2 },
    lineColor: [215, 215, 215] as [number, number, number],
    lineWidth: 0.12,
  },
  headStyles: {
    fontStyle: 'bold' as const,
    fontSize: 7.2,
    textColor: [0, 0, 0] as [number, number, number],
    fillColor: [255, 255, 255] as [number, number, number],
    lineColor: [0, 0, 0] as [number, number, number],
    lineWidth: { top: 0.4, bottom: 0.4, left: 0, right: 0 },
  },
  footStyles: {
    fontStyle: 'bold' as const,
    fontSize: 8,
    textColor: [0, 0, 0] as [number, number, number],
    fillColor: [255, 255, 255] as [number, number, number],
    lineColor: [0, 0, 0] as [number, number, number],
    lineWidth: { top: 0.4, bottom: 0, left: 0, right: 0 },
  },
  margin: { left: 12, right: 12 },
};

function garantirEspaco(doc: jsPDF, yAtual: number, necessario: number): number {
  const alturaPagina = doc.internal.pageSize.getHeight();
  if (yAtual + necessario > alturaPagina - 14) {
    doc.addPage();
    return 14;
  }
  return yAtual;
}

function tituloSecao(doc: jsPDF, texto: string, y: number): number {
  const novoY = garantirEspaco(doc, y, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);
  doc.text(texto, 12, novoY);
  return novoY + 2;
}

interface ItemComprovantePdf {
  titulo: string;
  subtitulo: string;
  dataUrl: string;
  nomeArquivo?: string;
}

function coletarItensComprovante(
  despesas: Despesa[],
  adiantamentos: Adiantamento[],
  mapaNome: Map<string, string>,
  incluirAnexosResponsavel: boolean = false
): ItemComprovantePdf[] {
  return [
    ...despesas.flatMap((d) => {
      const anexos = obterAnexosDespesa(d);
      const pagador = d.pagador_id ? mapaNome.get(d.pagador_id) ?? '?' : 'A definir';
      const statusLabel = d.status === 'pendente' ? 'Pendente' : 'Paga';
      const anexosDespesa = anexos.map((anexo, idx) => {
        const tipoLabel = labelTipoAnexo(anexo.tipo);
        const sufixoParte = anexos.length > 1 ? ` (${idx + 1}/${anexos.length})` : '';
        return {
          titulo: `Despesa: ${d.estabelecimento} — ${tipoLabel}${sufixoParte}`,
          subtitulo: `${formatarBRL(d.valor_total)}  ·  ${formatarDataBR(d.data_despesa)}  ·  ${d.status === 'pendente' ? 'Resp.' : 'Pago por'}: ${pagador}  ·  ${statusLabel}  ·  Arquivo: ${anexo.nome}`,
          dataUrl: anexo.data_url,
          nomeArquivo: anexo.nome,
        };
      });
      const anexosParciais = (d.pagamentos_parciais ?? []).flatMap((pp) => {
        const lista = pp.anexos ?? [];
        const ppPagador = mapaNome.get(pp.pagador_id) ?? '?';
        return lista.map((anexo, idx) => {
          const tipoLabel = labelTipoAnexo(anexo.tipo);
          const sufixoParte = lista.length > 1 ? ` (${idx + 1}/${lista.length})` : '';
          return {
            titulo: `Pagamento parcial: ${d.estabelecimento} — ${tipoLabel}${sufixoParte}`,
            subtitulo: `${formatarBRL(pp.valor)}  ·  ${formatarDataBR(pp.data)}  ·  Pago por: ${ppPagador}  ·  ${pp.forma_pagamento}${pp.observacoes ? `  ·  ${pp.observacoes}` : ''}  ·  Arquivo: ${anexo.nome}`,
            dataUrl: anexo.data_url,
            nomeArquivo: anexo.nome,
          };
        });
      });
      return [...anexosDespesa, ...anexosParciais];
    }),
    // Exclui comprovantes de pagamentos individuais feitos ao responsável (despesa_id preenchido);
    // comprovantes pagos diretamente ao fornecedor entram acima via pagamentos_parciais.
    ...adiantamentos
      .filter((a) => incluirAnexosResponsavel || !a.despesa_id)
      .flatMap((a) => {
        const anexos = obterAnexosAdiantamento(a);
        const origem = mapaNome.get(a.origem_id) ?? '?';
        const destino = mapaNome.get(a.destino_id) ?? '?';
        const statusLabel = a.status === 'previsto' ? 'Previsto' : 'Confirmado';
        return anexos.map((anexo, idx) => {
          const tipoLabel = labelTipoAnexo(anexo.tipo);
          const sufixoParte = anexos.length > 1 ? ` (${idx + 1}/${anexos.length})` : '';
          return {
            titulo: `Adiantamento: ${origem} -> ${destino} — ${tipoLabel}${sufixoParte}`,
            subtitulo: `${formatarBRL(a.valor)}  ·  ${formatarDataBR(a.data)}  ·  ${statusLabel}  ·  ${a.forma_pagamento}${a.observacoes ? `  ·  ${a.observacoes}` : ''}  ·  Arquivo: ${anexo.nome}`,
            dataUrl: anexo.data_url,
            nomeArquivo: anexo.nome,
          };
        });
      }),
  ];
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

function renderizarCabecalhoAnexo(
  doc: jsPDF,
  item: ItemComprovantePdf,
  idx: number,
  largura: number,
  yInicial: number,
  sufixoPagina: string = ''
): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text(`Anexo ${idx + 1}. ${item.titulo}${sufixoPagina}`, 12, yInicial);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(item.subtitulo, 12, yInicial + 4.5);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(12, yInicial + 6.5, largura - 12, yInicial + 6.5);
}

function desenharImagemNoJsPdf(
  doc: jsPDF,
  imgDataUrl: string,
  largura: number,
  yInicial: number
): void {
  const alturaPagina = doc.internal.pageSize.getHeight();
  const larguraUtil = largura - 24;
  const maxAlturaImg = alturaPagina - (yInicial + 10) - 16;
  try {
    const props = doc.getImageProperties(imgDataUrl);
    const ratio = props.width && props.height ? props.width / props.height : 0.75;
    let imgW = larguraUtil;
    let imgH = imgW / ratio;
    if (imgH > maxAlturaImg) {
      imgH = maxAlturaImg;
      imgW = imgH * ratio;
    }
    const imgX = 12 + (larguraUtil - imgW) / 2;
    const format = imgDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    doc.addImage(imgDataUrl, format, imgX, yInicial + 10, imgW, imgH);
  } catch {
    doc.setFontSize(8);
    doc.text('[Não foi possível renderizar esta imagem no PDF]', 12, yInicial + 16);
  }
}

async function renderizarAnexoNoJsPdf(
  doc: jsPDF,
  item: ItemComprovantePdf,
  idx: number,
  largura: number,
  yInicial: number
): Promise<boolean> {
  if (!ehDataUrlComprovanteValida(item.dataUrl)) {
    renderizarCabecalhoAnexo(doc, item, idx, largura, yInicial);
    doc.setFontSize(8.5);
    doc.text('[Formato de comprovante inválido ou não permitido]', 12, yInicial + 15);
    return false;
  }
  if (!isPdfDataUrl(item.dataUrl)) {
    renderizarCabecalhoAnexo(doc, item, idx, largura, yInicial);
    desenharImagemNoJsPdf(doc, item.dataUrl, largura, yInicial);
    return false;
  }

  // Converte cada página do PDF em imagem para embutir direto abaixo do cabeçalho do anexo
  const paginasImg = await renderizarPdfComoImagens(item.dataUrl, {
    scale: 1.6,
    maxPaginas: 6,
    qualidade: 0.85,
  });

  if (paginasImg.length > 0) {
    paginasImg.forEach((imgDataUrl, pIdx) => {
      if (pIdx > 0) doc.addPage();
      const sufixo = paginasImg.length > 1 ? ` — pág. ${pIdx + 1}/${paginasImg.length}` : '';
      renderizarCabecalhoAnexo(doc, item, idx, largura, pIdx === 0 ? yInicial : 16, sufixo);
      desenharImagemNoJsPdf(doc, imgDataUrl, largura, pIdx === 0 ? yInicial : 16);
    });
    return false;
  }

  // Fallback caso não consiga rasterizar o PDF: mantém capa + mescla original via pdf-lib
  renderizarCabecalhoAnexo(doc, item, idx, largura, yInicial);
  doc.setFontSize(8.5);
  doc.text(
    `Documento PDF anexado a seguir: ${item.nomeArquivo || 'comprovante.pdf'}`,
    12,
    yInicial + 15
  );
  return true;
}

async function mesclarPdfsAnexados(
  baseBytes: Uint8Array,
  itensPdf: ItemComprovantePdf[]
): Promise<Uint8Array> {
  if (itensPdf.length === 0) return baseBytes;
  const pdfFinal = await PDFDocument.load(baseBytes);

  for (const item of itensPdf) {
    if (!ehDataUrlComprovanteValida(item.dataUrl)) continue;
    try {
      const anexoBytes = dataUrlParaBytes(item.dataUrl);
      const anexoDoc = await PDFDocument.load(anexoBytes);
      const indices = anexoDoc.getPageIndices().slice(0, 6);
      const paginas = await pdfFinal.copyPages(anexoDoc, indices);
      for (const pagina of paginas) {
        pagina.node.delete(PDFName.of('Annots'));
        pagina.node.delete(PDFName.of('AA'));
        pdfFinal.addPage(pagina);
      }
    } catch {
      // Se um PDF estiver corrompido ou protegido por senha, mantém apenas a capa do anexo
    }
  }

  return pdfFinal.save();
}

export async function baixarRelatorioPdf(params: {
  tipo: TipoRelatorioPdf;
  evento: Evento;
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
  resumo: ResumoEvento;
  filtroStatusCat?: 'todas' | 'pagas' | 'pendentes';
  filtroPessoaId?: string;
  incluirAnexos?: boolean;
  incluirAnexosResponsavel?: boolean;
}): Promise<void> {
  const {
    tipo,
    evento,
    participantes,
    despesas,
    adiantamentos,
    resumo,
    filtroStatusCat = 'todas',
    filtroPessoaId = 'todas',
    incluirAnexos = false,
    incluirAnexosResponsavel = false,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const dataEmissao = formatarDataBR(obterDataLocalHoje());
  const periodo = formatarPeriodoEvento(evento.data_inicio, evento.data_fim);
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));

  // Selo de status do demonstrativo
  const seloStatus =
    evento.status === 'encerrado'
      ? 'Fechamento definitivo'
      : resumo.total_pendente_centavos > 0
      ? 'Demonstrativo provisório'
      : 'Demonstrativo atualizado';

  // Cabeçalho branco e preto compacto
  doc.setTextColor(0, 0, 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${evento.nome.toUpperCase()}  ·  ${periodo}  ·  ${seloStatus}`, 12, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(TITULOS_PDF[tipo], 12, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    `${participantes.length} participante(s)  ·  Emitido em ${dataEmissao}`,
    12,
    24
  );

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(12, 26.5, largura - 12, 26.5);

  let y = 32;

  const relAd = montarRelatorioAdiantamentos(participantes, adiantamentos, despesas);

  if (tipo === 'geral') {
    // KPIs
    autoTable(doc, {
      ...ESTILO_TABELA_PB,
      startY: y,
      head: [['TOTAL PAGO', 'PENDENTE (A PAGAR)', 'TOTAL PREVISTO', 'ADIANTAMENTOS']],
      body: [
        [
          formatarBRL(resumo.total),
          formatarBRL(resumo.total_pendente),
          formatarBRL(resumo.total_previsto),
          formatarBRL(relAd.total),
        ],
      ],
      styles: { ...ESTILO_TABELA_PB.styles, fontSize: 10.5, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'left' },
        1: { halign: 'left' },
        2: { halign: 'left' },
        3: { halign: 'left' },
      },
    });
    y = getLastY(doc, y) + 8;

    // Despesas
    let numSecao = 1;
    y = tituloSecao(doc, `${numSecao++}. Despesas registradas (${despesas.length})`, y);
    if (despesas.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('Nenhuma despesa cadastrada neste evento.', 12, y + 3.5);
      y += 8;
    } else {
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Descrição', 'Situação', 'Pagador / Resp.', 'Valor']],
        body: despesas.map((d) => [
          formatarDataBR(d.data_despesa),
          `${d.estabelecimento} (${d.forma_pagamento})`,
          d.status === 'pendente' ? 'Pendente' : 'Paga',
          d.pagador_id ? mapaNome.get(d.pagador_id) ?? '?' : 'A definir',
          formatarBRL(d.valor_total),
        ]),
        foot: [
          [
            '',
            '',
            '',
            `Pago: ${formatarBRL(resumo.total)} | Pend.: ${formatarBRL(resumo.total_pendente)}`,
            formatarBRL(resumo.total_previsto),
          ],
        ],
        columnStyles: {
          0: { cellWidth: 20 },
          2: { cellWidth: 18 },
          4: { halign: 'right', cellWidth: 26 },
        },
      });
      y = getLastY(doc, y) + 6;
    }

    // Despesas em aberto por pessoa (pagos vs. pendentes em cada despesa pendente)
    const detalhesPend = montarDetalheDespesasPendentes(despesas, participantes, adiantamentos);
    if (detalhesPend.length > 0) {
      y = tituloSecao(doc, `${numSecao++}. Despesas em aberto por pessoa`, y) + 3.5;
      for (const det of detalhesPend) {
        y = garantirEspaco(doc, y, 16);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        doc.text(
          `${det.despesa.estabelecimento} — ${det.qtd_pagos}/${det.qtd_total} pagaram | Recebido: ${formatarBRL(det.recebido)} | Falta: ${formatarBRL(det.falta)}`,
          12,
          y
        );
        y += 2;
        autoTable(doc, {
          ...ESTILO_TABELA_PB,
          startY: y,
          head: [['Pessoa', 'Cota', 'Pago', 'Falta', 'Situação']],
          body: det.pessoas.map((pes) => [
            pes.destino_nome ? `${pes.nome} (p/ ${pes.destino_nome})` : pes.nome,
            formatarBRL(pes.cota),
            pes.pago_centavos > 0 ? formatarBRL(pes.pago) : '—',
            pes.falta_centavos > 0 ? formatarBRL(pes.falta) : '—',
            pes.quitado ? 'Pago' : 'Em aberto',
          ]),
          columnStyles: {
            1: { halign: 'right', cellWidth: 24 },
            2: { halign: 'right', cellWidth: 24 },
            3: { halign: 'right', cellWidth: 24 },
            4: { halign: 'right', cellWidth: 22 },
          },
        });
        y = getLastY(doc, y) + 5;
      }
      y += 2;
    }

    // Adiantamentos Gerais (separados dos pagamentos parciais de despesas pendentes)
    y = tituloSecao(doc, `${numSecao++}. Adiantamentos gerais (${relAd.gerais.length})`, y);
    if (relAd.gerais.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('Nenhum adiantamento geral registrado.', 12, y + 3.5);
      y += 8;
    } else {
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Origem -> Destino', 'Motivo / Referência', 'Situação', 'Forma', 'Valor']],
        body: relAd.gerais.map((a) => [
          formatarDataBR(a.data),
          `${a.origem_nome} -> ${a.destino_nome}`,
          a.observacoes ?? '—',
          a.status === 'previsto' ? 'Previsto' : 'Confirmado',
          a.forma_pagamento,
          formatarBRL(a.valor),
        ]),
        foot: [
          [
            {
              content:
                relAd.total_previsto_centavos > 0
                  ? `Total confirmado (Previsto: ${formatarBRL(relAd.total_previsto)})`
                  : 'Total confirmado',
              colSpan: 5,
              styles: { halign: 'right' },
            },
            formatarBRL(relAd.total_gerais),
          ],
        ],
        columnStyles: {
          0: { cellWidth: 19 },
          3: { cellWidth: 19 },
          4: { cellWidth: 18 },
          5: { halign: 'right', cellWidth: 24 },
        },
      });
      y = getLastY(doc, y) + 6;
    }

    // Categorias (pagas)
    if (resumo.por_categoria.length > 0) {
      y = tituloSecao(doc, `${numSecao++}. Resumo por categoria (pagas)`, y);
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Categoria', 'Itens', '%', 'Valor']],
        body: resumo.por_categoria.map((c) => [
          c.categoria,
          String(c.quantidade_itens),
          `${c.porcentagem}%`,
          formatarBRL(c.valor),
        ]),
        columnStyles: {
          1: { halign: 'right', cellWidth: 16 },
          2: { halign: 'right', cellWidth: 16 },
          3: { halign: 'right', cellWidth: 26 },
        },
      });
      y = getLastY(doc, y) + 6;
    }

    // Saldo por participante
    if (participantes.length > 0) {
      y = tituloSecao(doc, `${numSecao++}. Saldo por participante (${participantes.length})`, y);
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Participante', 'Cota', 'Desp. pagas', 'Adiant. Env./Rec.', 'Adiant. prev.', 'Prev. desp.', 'Saldo']],
        body: resumo.por_participante.map((r) => [
          r.participante.nome,
          formatarBRL(r.cota),
          formatarBRL(r.despesas_pagas),
          `${formatarBRL(r.adiantamentos_enviados)} / ${formatarBRL(r.adiantamentos_recebidos)}`,
          r.adiantamentos_previstos_centavos > 0 ? formatarBRL(r.adiantamentos_previstos) : '—',
          r.cota_pendente_centavos > 0 ? formatarBRL(r.cota_pendente) : '—',
          `${r.saldo_centavos > 0 ? '+' : ''}${formatarBRL(r.saldo)}`,
        ]),
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right' },
          3: { halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right', fontStyle: 'bold' },
        },
      });
      y = getLastY(doc, y) + 6;

      // Acerto mínimo
      y = tituloSecao(doc, `${numSecao}. Acerto de contas sugerido`, y);
      if (resumo.acerto_minimo.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text('Tudo quitado! Nenhuma transferência pendente.', 12, y + 3.5);
      } else {
        autoTable(doc, {
          ...ESTILO_TABELA_PB,
          startY: y,
          head: [['Transferência', 'Pix Destino', 'Valor']],
          body: resumo.acerto_minimo.map((t) => [
            `${t.de.nome} -> ${t.para.nome}`,
            t.para.chave_pix ?? '—',
            formatarBRL(t.valor),
          ]),
          columnStyles: { 2: { halign: 'right', cellWidth: 26, fontStyle: 'bold' } },
        });
      }
    }
  } else if (tipo === 'categorias') {
    const relCat = agruparItensPorCategoria(despesas, participantes, { status: filtroStatusCat });
    for (const grupo of relCat.grupos) {
      y = tituloSecao(
        doc,
        `${grupo.categoria} (${grupo.quantidade_itens}) — ${formatarBRL(grupo.valor)} (${grupo.porcentagem}%)`,
        y
      );
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Item', 'Estabelecimento', 'Pagador / Resp.', 'Status', 'Valor']],
        body: grupo.itens.map((i) => [
          formatarDataBR(i.data_despesa),
          i.descricao,
          i.estabelecimento,
          i.pagador_nome,
          i.status === 'pendente' ? 'Pendente' : 'Paga',
          formatarBRL(i.valor),
        ]),
        columnStyles: {
          0: { cellWidth: 20 },
          4: { cellWidth: 18 },
          5: { halign: 'right', cellWidth: 24 },
        },
      });
      y = getLastY(doc, y) + 7;
    }
  } else if (tipo === 'pessoas') {
    const relPessoas = montarRelatorioPorPessoa(participantes, despesas, adiantamentos, resumo);
    const lista =
      filtroPessoaId === 'todas'
        ? relPessoas
        : relPessoas.filter((r) => r.resumo.participante.id === filtroPessoaId);
    for (const rp of lista) {
      const r = rp.resumo;
      y = tituloSecao(
        doc,
        `${r.participante.nome} — Saldo: ${r.saldo_centavos > 0 ? '+' : ''}${formatarBRL(r.saldo)}`,
        y
      );
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Cota paga', 'Despesas pagas', 'Adiant. Env. / Rec.', 'Previsto restante']],
        body: [
          [
            formatarBRL(r.cota),
            formatarBRL(r.despesas_pagas),
            `${formatarBRL(r.adiantamentos_enviados)} / ${formatarBRL(r.adiantamentos_recebidos)}`,
            formatarBRL(r.cota_pendente),
          ],
        ],
      });
      y = getLastY(doc, y) + 2;
      if (rp.itens_rateados.length > 0) {
        autoTable(doc, {
          ...ESTILO_TABELA_PB,
          startY: y,
          head: [['Data', 'Item', 'Estabelecimento', 'Divisão', 'Parte']],
          body: rp.itens_rateados.map((i) => [
            formatarDataBR(i.data_despesa),
            `${i.descricao}${i.status === 'pendente' ? ' (Pendente)' : ''}`,
            i.estabelecimento,
            `${formatarBRL(i.valor_item)} ÷ ${i.dividido_entre_qtd}`,
            formatarBRL(i.minha_parte),
          ]),
          columnStyles: { 4: { halign: 'right', cellWidth: 24, fontStyle: 'bold' } },
        });
        y = getLastY(doc, y) + 8;
      } else {
        y += 6;
      }
    }
  } else if (tipo === 'adiantamentos') {
    y = tituloSecao(doc, 'Resumo por Participante', y);
    autoTable(doc, {
      ...ESTILO_TABELA_PB,
      startY: y,
      head: [['Participante', 'Enviado', 'Recebido', 'Líquido']],
      body: relAd.por_pessoa
        .filter((p) => p.enviado_centavos > 0 || p.recebido_centavos > 0)
        .map((p) => [
          p.participante.nome,
          formatarBRL(p.enviado),
          formatarBRL(p.recebido),
          formatarBRL(p.liquido),
        ]),
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
    });
    y = getLastY(doc, y) + 8;

    y = tituloSecao(doc, `Adiantamentos gerais (${relAd.gerais.length})`, y);
    if (relAd.gerais.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('Nenhum adiantamento geral registrado.', 12, y + 3.5);
      y += 8;
    } else {
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Origem -> Destino', 'Motivo / Referência', 'Situação', 'Forma', 'Valor']],
        body: relAd.gerais.map((a) => [
          formatarDataBR(a.data),
          `${a.origem_nome} -> ${a.destino_nome}`,
          a.observacoes ?? '—',
          a.status === 'previsto' ? 'Previsto' : 'Confirmado',
          a.forma_pagamento,
          formatarBRL(a.valor),
        ]),
        foot: [
          [
            {
              content:
                relAd.total_previsto_centavos > 0
                  ? `Total confirmado (Previsto: ${formatarBRL(relAd.total_previsto)})`
                  : 'Total confirmado',
              colSpan: 5,
              styles: { halign: 'right' },
            },
            formatarBRL(relAd.total_gerais),
          ],
        ],
        columnStyles: {
          0: { cellWidth: 19 },
          3: { cellWidth: 19 },
          4: { cellWidth: 18 },
          5: { halign: 'right', cellWidth: 24 },
        },
      });
      y = getLastY(doc, y) + 8;
    }

    if (relAd.parciais_despesas.length > 0) {
      y = tituloSecao(
        doc,
        `Pagamentos parciais de despesas pendentes (${relAd.parciais_despesas.length})`,
        y
      );
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Origem -> Destino', 'Despesa vinculada', 'Forma', 'Valor']],
        body: relAd.parciais_despesas.map((a) => [
          formatarDataBR(a.data),
          `${a.origem_nome} -> ${a.destino_nome}`,
          a.despesa_nome ?? a.observacoes ?? '—',
          a.forma_pagamento,
          formatarBRL(a.valor),
        ]),
        foot: [
          [
            { content: 'Total parcial', colSpan: 4, styles: { halign: 'right' } },
            formatarBRL(relAd.total_parciais),
          ],
        ],
        columnStyles: {
          0: { cellWidth: 22 },
          3: { cellWidth: 22 },
          4: { halign: 'right', cellWidth: 28 },
        },
      });
    }
  } else if (tipo === 'pendentes') {
    const relPend = montarRelatorioPendentes(despesas);
    y = tituloSecao(doc, `Total Pendente: ${formatarBRL(relPend.total)}`, y) + 3.5;
    if (relPend.sem_responsavel.length > 0) {
      y = tituloSecao(doc, `Sem pagador definido (${relPend.sem_responsavel.length})`, y);
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Descrição', 'Itens', 'Valor']],
        body: relPend.sem_responsavel.map((d) => [
          formatarDataBR(d.data_despesa),
          d.estabelecimento,
          String(d.itens.length),
          formatarBRL(d.valor_total),
        ]),
        columnStyles: { 3: { halign: 'right', cellWidth: 28 } },
      });
      y = getLastY(doc, y) + 8;
    }
    if (relPend.com_responsavel.length > 0) {
      y = tituloSecao(doc, `Com responsável definido (${relPend.com_responsavel.length})`, y);
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Data', 'Descrição', 'Responsável', 'Valor']],
        body: relPend.com_responsavel.map((d) => [
          formatarDataBR(d.data_despesa),
          d.estabelecimento,
          mapaNome.get(d.pagador_id) ?? '?',
          formatarBRL(d.valor_total),
        ]),
        columnStyles: { 3: { halign: 'right', cellWidth: 28 } },
      });
      y = getLastY(doc, y) + 6;
    }
    const detalhesPend = montarDetalheDespesasPendentes(despesas, participantes, adiantamentos);
    for (const det of detalhesPend) {
      y = tituloSecao(
        doc,
        `Em aberto por pessoa — ${det.despesa.estabelecimento} (${det.qtd_pagos}/${det.qtd_total} pagaram | Falta: ${formatarBRL(det.falta)})`,
        y + 2
      );
      autoTable(doc, {
        ...ESTILO_TABELA_PB,
        startY: y,
        head: [['Pessoa', 'Cota', 'Pago', 'Falta', 'Situação']],
        body: det.pessoas.map((pes) => [
          pes.destino_nome ? `${pes.nome} (p/ ${pes.destino_nome})` : pes.nome,
          formatarBRL(pes.cota),
          pes.pago_centavos > 0 ? formatarBRL(pes.pago) : '—',
          pes.falta_centavos > 0 ? formatarBRL(pes.falta) : '—',
          pes.quitado ? 'Pago' : 'Em aberto',
        ]),
        columnStyles: {
          1: { halign: 'right', cellWidth: 24 },
          2: { halign: 'right', cellWidth: 24 },
          3: { halign: 'right', cellWidth: 24 },
          4: { halign: 'right', cellWidth: 22 },
        },
      });
      y = getLastY(doc, y) + 6;
    }
  }

  const anexosParaMesclar: ItemComprovantePdf[] = [];

  if (tipo === 'comprovantes') {
    const itensComprovante = coletarItensComprovante(
      despesas,
      adiantamentos,
      mapaNome,
      incluirAnexosResponsavel
    );
    if (itensComprovante.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text('Nenhum comprovante/foto de nota arquivado neste evento.', 12, y + 4);
    } else {
      for (let idx = 0; idx < itensComprovante.length; idx++) {
        if (idx > 0) {
          doc.addPage();
          y = 16;
        }
        const precisaMesclar = await renderizarAnexoNoJsPdf(doc, itensComprovante[idx], idx, largura, y);
        if (precisaMesclar) anexosParaMesclar.push(itensComprovante[idx]);
      }
    }
  }

  // Anexos de comprovantes no Relatório Geral (quando marcado)
  if (tipo === 'geral' && incluirAnexos) {
    const itensComprovante = coletarItensComprovante(
      despesas,
      adiantamentos,
      mapaNome,
      incluirAnexosResponsavel
    );
    for (let idx = 0; idx < itensComprovante.length; idx++) {
      doc.addPage();
      const precisaMesclar = await renderizarAnexoNoJsPdf(doc, itensComprovante[idx], idx, largura, 16);
      if (precisaMesclar) anexosParaMesclar.push(itensComprovante[idx]);
    }
  }

  // Rodapé com numeração de páginas
  const totalPaginas = doc.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    const altura = doc.internal.pageSize.getHeight();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(80, 80, 80);
    doc.text(evento.nome, 14, altura - 8);
    doc.text(`Página ${i} de ${totalPaginas}`, largura - 14, altura - 8, { align: 'right' });
  }

  const nomeArquivo = `rateio-${slugify(evento.nome)}-${tipo}-${obterDataLocalHoje()}.pdf`;
  if (anexosParaMesclar.length === 0) {
    doc.save(nomeArquivo);
    return;
  }

  const baseArrayBuffer = doc.output('arraybuffer');
  const bytesFinais = await mesclarPdfsAnexados(
    new Uint8Array(baseArrayBuffer),
    anexosParaMesclar
  );
  const bufferCopia = bytesFinais.buffer.slice(
    bytesFinais.byteOffset,
    bytesFinais.byteOffset + bytesFinais.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([bufferCopia], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
