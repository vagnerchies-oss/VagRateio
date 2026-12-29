import type {
  Adiantamento,
  Despesa,
  Evento,
  PacoteBackupCompletoJson,
  PacoteEventoJson,
  Participante,
  ResumoEvento,
} from '../types';
import { formatarDataBR, formatarPeriodoEvento, obterDataLocalHoje } from './date';
import { formatarBRL } from './money';
import { gerarXlsxBytes, sanitizarCelula, type PlanilhaXlsx } from './xlsx-generator';

function slugify(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'evento';
}

export function baixarBlob(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Gera texto formatado para envio no WhatsApp.
 */
export function gerarTextoWhatsApp(
  evento: Evento,
  resumo: ResumoEvento,
  opcoes?: { incluirCategorias?: boolean; incluirPix?: boolean }
): string {
  const incluirCategorias = opcoes?.incluirCategorias ?? true;
  const incluirPix = opcoes?.incluirPix ?? true;

  const linhas: string[] = [];
  linhas.push(`*${evento.nome}*`);
  linhas.push(`📅 ${formatarPeriodoEvento(evento.data_inicio, evento.data_fim)}`);
  linhas.push(`💰 *Total geral (pago):* ${formatarBRL(resumo.total)}`);
  if (resumo.total_pendente_centavos > 0) {
    linhas.push(`⏳ *Pendente (a pagar):* ${formatarBRL(resumo.total_pendente)}`);
    linhas.push(`📊 *Total previsto:* ${formatarBRL(resumo.total_previsto)}`);
  }
  linhas.push(`👥 *Participantes:* ${resumo.por_participante.length}`);
  linhas.push('');

  if (incluirCategorias && resumo.por_categoria.length > 0) {
    linhas.push('*Por categoria:*');
    for (const c of resumo.por_categoria) {
      linhas.push(`• ${c.categoria}: ${formatarBRL(c.valor)} (${c.porcentagem}%)`);
    }
    linhas.push('');
  }

  linhas.push('*Resumo individual:*');
  for (const r of resumo.por_participante) {
    const status =
      r.saldo_centavos > 0
        ? `recebe ${formatarBRL(r.saldo)}`
        : r.saldo_centavos < 0
        ? `paga ${formatarBRL(Math.abs(r.saldo))}`
        : 'quitado';
    const extras: string[] = [`cota ${formatarBRL(r.cota)}`];
    if (r.despesas_pagas_centavos > 0) extras.push(`pagou ${formatarBRL(r.despesas_pagas)}`);
    if (r.adiantamentos_enviados_centavos > 0) {
      extras.push(`adiantou ${formatarBRL(r.adiantamentos_enviados)}`);
    }
    if (r.adiantamentos_recebidos_centavos > 0) {
      extras.push(`recebeu adiant. ${formatarBRL(r.adiantamentos_recebidos)}`);
    }
    if (r.cota_pendente_centavos > 0) {
      extras.push(`previsto ${formatarBRL(r.cota_pendente)}`);
    }
    linhas.push(`• *${r.participante.nome}*: ${status} (${extras.join(', ')})`);
  }

  linhas.push('');
  if (resumo.acerto_minimo.length > 0) {
    linhas.push('*Acerto sugerido:*');
    for (const t of resumo.acerto_minimo) {
      const pix =
        incluirPix && t.para.chave_pix ? ` (Pix: ${t.para.chave_pix})` : '';
      linhas.push(`➡️ ${t.de.nome} → ${t.para.nome}: *${formatarBRL(t.valor)}*${pix}`);
    }
  } else {
    linhas.push('✅ *Tudo quitado! Nenhuma transferência pendente.*');
  }

  return linhas.join('\n');
}

function montarPlanilhasEvento(
  evento: Evento,
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[],
  resumo: ResumoEvento
): PlanilhaXlsx[] {
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));

  const planilhaResumo: PlanilhaXlsx = {
    nome: 'Resumo',
    cabecalhos: [
      'Participante',
      'Cota (R$)',
      'Despesas Pagas (R$)',
      'Adiantamentos Enviados (R$)',
      'Adiantamentos Recebidos (R$)',
      'Saldo Final (R$)',
      'Situacao',
    ],
    linhas: resumo.por_participante.map((r) => [
      r.participante.nome,
      r.cota,
      r.despesas_pagas,
      r.adiantamentos_enviados,
      r.adiantamentos_recebidos,
      r.saldo,
      r.saldo_centavos > 0 ? 'Recebe' : r.saldo_centavos < 0 ? 'Paga' : 'Quitado',
    ]),
  };

  const planilhaItens: PlanilhaXlsx = {
    nome: 'Despesas e Itens',
    cabecalhos: [
      'Evento',
      'Status',
      'Data',
      'Estabelecimento',
      'Pagador',
      'Forma Pagamento',
      'Item',
      'Categoria',
      'Qtd',
      'Unidade',
      'Valor Unit. (R$)',
      'Valor Total (R$)',
      'Dividido Entre',
    ],
    linhas: despesas.flatMap((d) =>
      d.itens.map((i) => [
        evento.nome,
        d.status === 'pendente' ? 'Pendente' : 'Paga',
        formatarDataBR(d.data_despesa),
        d.estabelecimento,
        d.pagador_id ? mapaNome.get(d.pagador_id) ?? 'Desconhecido' : 'A definir',
        d.forma_pagamento,
        i.descricao,
        i.categoria,
        i.quantidade,
        i.unidade,
        i.valor_unitario,
        i.valor_total,
        i.participantes_ids.map((id) => mapaNome.get(id) ?? '?').join(', '),
      ])
    ),
  };

  const planilhaAdiantamentos: PlanilhaXlsx = {
    nome: 'Adiantamentos',
    cabecalhos: ['Data', 'Origem', 'Destino', 'Valor (R$)', 'Forma Pagamento', 'Observacoes'],
    linhas: adiantamentos.map((a) => [
      formatarDataBR(a.data),
      mapaNome.get(a.origem_id) ?? '?',
      mapaNome.get(a.destino_id) ?? '?',
      a.valor,
      a.forma_pagamento,
      a.observacoes ?? '',
    ]),
  };

  const planilhaAcerto: PlanilhaXlsx = {
    nome: 'Acerto Final',
    cabecalhos: ['De', 'Para', 'Valor (R$)', 'Chave Pix Destino'],
    linhas: resumo.acerto_minimo.map((t) => [
      t.de.nome,
      t.para.nome,
      t.valor,
      t.para.chave_pix ?? '',
    ]),
  };

  return [planilhaResumo, planilhaItens, planilhaAdiantamentos, planilhaAcerto];
}

export function exportarEventoXlsx(
  evento: Evento,
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[],
  resumo: ResumoEvento
): void {
  const planilhas = montarPlanilhasEvento(evento, participantes, despesas, adiantamentos, resumo);
  const bytes = gerarXlsxBytes(planilhas);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  baixarBlob(blob, `rateio-${slugify(evento.nome)}-${obterDataLocalHoje()}.xlsx`);
}

function escaparCsv(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return String(val).replace('.', ',');
  const safe = sanitizarCelula(String(val));
  if (/[;"\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportarEventoCsv(
  evento: Evento,
  participantes: Participante[],
  despesas: Despesa[]
): void {
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));
  const cabecalho = [
    'Evento',
    'Status',
    'Data',
    'Estabelecimento',
    'Pagador',
    'Forma Pagamento',
    'Item',
    'Categoria',
    'Qtd',
    'Unidade',
    'Valor Unit.',
    'Valor Total',
    'Dividido Entre',
  ];

  const linhas = [cabecalho.map(escaparCsv).join(';')];
  for (const d of despesas) {
    for (const i of d.itens) {
      linhas.push(
        [
          evento.nome,
          d.status === 'pendente' ? 'Pendente' : 'Paga',
          formatarDataBR(d.data_despesa),
          d.estabelecimento,
          d.pagador_id ? mapaNome.get(d.pagador_id) ?? '?' : 'A definir',
          d.forma_pagamento,
          i.descricao,
          i.categoria,
          i.quantidade,
          i.unidade,
          i.valor_unitario,
          i.valor_total,
          i.participantes_ids.map((id) => mapaNome.get(id) ?? '?').join(', '),
        ]
          .map(escaparCsv)
          .join(';')
      );
    }
  }

  // BOM UTF-8 para abrir com acentuação correta no Excel brasileiro
  const blob = new Blob([`\uFEFF${linhas.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8',
  });
  baixarBlob(blob, `rateio-${slugify(evento.nome)}-${obterDataLocalHoje()}.csv`);
}

export function gerarPacoteEventoJson(
  evento: Evento,
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[]
): PacoteEventoJson {
  return {
    versao: 1,
    tipo: 'rateio-evento',
    exportado_em: new Date().toISOString(),
    evento,
    participantes,
    despesas,
    adiantamentos,
  };
}

export function exportarEventoJson(
  evento: Evento,
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[]
): void {
  const pacote = gerarPacoteEventoJson(evento, participantes, despesas, adiantamentos);
  const blob = new Blob([JSON.stringify(pacote, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  baixarBlob(blob, `rateio-${slugify(evento.nome)}-${obterDataLocalHoje()}.json`);
}

export function exportarBackupCompletoJson(dados: {
  eventos: Evento[];
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
}): void {
  const pacote: PacoteBackupCompletoJson = {
    versao: 1,
    tipo: 'rateio-backup-completo',
    exportado_em: new Date().toISOString(),
    ...dados,
  };
  const blob = new Blob([JSON.stringify(pacote, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  baixarBlob(blob, `rateio-backup-completo-${obterDataLocalHoje()}.json`);
}

export const MAX_IMPORT_JSON_BYTES = 5 * 1024 * 1024;
const MAX_REGISTROS_POR_COLECAO = 5000;
const MAX_ITENS_POR_DESPESA = 1000;

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function validarRegistroBase(raw: unknown, nomeColecao: string): Record<string, unknown> {
  if (!ehObjeto(raw) || typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error(`Registro inválido em ${nomeColecao}: identificador ausente.`);
  }
  return raw;
}

function validarEventoObjeto(raw: unknown): void {
  const ev = validarRegistroBase(raw, 'eventos');
  if (typeof ev.nome !== 'string' || !ev.nome.trim()) {
    throw new Error('Dados do evento ausentes ou inválidos no JSON.');
  }
}

function validarParticipantesArray(raw: unknown, eventoIdEsperado?: string): void {
  if (!Array.isArray(raw) || raw.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Lista de participantes inválida ou excede o limite permitido.');
  }
  const ids = new Set<string>();
  for (const item of raw) {
    const p = validarRegistroBase(item, 'participantes');
    if (ids.has(p.id as string)) {
      throw new Error('Arquivo contém participantes com identificador duplicado.');
    }
    ids.add(p.id as string);
    if (typeof p.evento_id !== 'string' || typeof p.nome !== 'string') {
      throw new Error('Participante com campos obrigatórios inválidos.');
    }
    if (eventoIdEsperado && p.evento_id !== eventoIdEsperado) {
      throw new Error('Arquivo de evento contém participante de outro evento.');
    }
  }
}

function validarDespesasArray(raw: unknown, eventoIdEsperado?: string): void {
  if (!Array.isArray(raw) || raw.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Lista de despesas inválida ou excede o limite permitido.');
  }
  const ids = new Set<string>();
  for (const item of raw) {
    const d = validarRegistroBase(item, 'despesas');
    if (ids.has(d.id as string)) {
      throw new Error('Arquivo contém despesas com identificador duplicado.');
    }
    ids.add(d.id as string);
    if (
      typeof d.evento_id !== 'string' ||
      typeof d.estabelecimento !== 'string' ||
      typeof d.pagador_id !== 'string' ||
      typeof d.valor_total !== 'number' ||
      !Number.isFinite(d.valor_total) ||
      !Array.isArray(d.itens) ||
      d.itens.length > MAX_ITENS_POR_DESPESA
    ) {
      throw new Error('Despesa com estrutura ou valores inválidos.');
    }
    if (eventoIdEsperado && d.evento_id !== eventoIdEsperado) {
      throw new Error('Arquivo de evento contém despesa de outro evento.');
    }
    for (const sub of d.itens) {
      if (
        !ehObjeto(sub) ||
        typeof sub.id !== 'string' ||
        typeof sub.valor_total !== 'number' ||
        !Number.isFinite(sub.valor_total) ||
        typeof sub.quantidade !== 'number' ||
        !Number.isFinite(sub.quantidade) ||
        typeof sub.valor_unitario !== 'number' ||
        !Number.isFinite(sub.valor_unitario) ||
        !Array.isArray(sub.participantes_ids) ||
        !sub.participantes_ids.every((pid) => typeof pid === 'string')
      ) {
        throw new Error('Item de despesa com estrutura ou valores inválidos.');
      }
      if (sub.pesos !== undefined) {
        if (
          !ehObjeto(sub.pesos) ||
          !Object.values(sub.pesos).every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
        ) {
          throw new Error('Pesos de item de despesa inválidos.');
        }
      }
    }
  }
}

function validarAdiantamentosArray(raw: unknown, eventoIdEsperado?: string): void {
  if (!Array.isArray(raw) || raw.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Lista de adiantamentos inválida ou excede o limite permitido.');
  }
  const ids = new Set<string>();
  for (const item of raw) {
    const a = validarRegistroBase(item, 'adiantamentos');
    if (ids.has(a.id as string)) {
      throw new Error('Arquivo contém adiantamentos com identificador duplicado.');
    }
    ids.add(a.id as string);
    if (
      typeof a.evento_id !== 'string' ||
      typeof a.origem_id !== 'string' ||
      typeof a.destino_id !== 'string' ||
      typeof a.valor !== 'number' ||
      !Number.isFinite(a.valor) ||
      a.valor <= 0
    ) {
      throw new Error('Adiantamento com estrutura ou valor inválido.');
    }
    if (eventoIdEsperado && a.evento_id !== eventoIdEsperado) {
      throw new Error('Arquivo de evento contém adiantamento de outro evento.');
    }
  }
}

export function validarPacoteEventoJson(raw: unknown): PacoteEventoJson {
  if (!ehObjeto(raw)) {
    throw new Error('Arquivo JSON inválido.');
  }
  if (raw.tipo !== 'rateio-evento' || raw.versao !== 1) {
    throw new Error('Este arquivo não é um pacote válido de evento do RateioDeDespesas.');
  }
  validarEventoObjeto(raw.evento);
  const eventoId = (raw.evento as Record<string, unknown>).id as string;
  validarParticipantesArray(raw.participantes, eventoId);
  validarDespesasArray(raw.despesas, eventoId);
  validarAdiantamentosArray(raw.adiantamentos, eventoId);
  return raw as unknown as PacoteEventoJson;
}

export function validarBackupCompletoJson(raw: unknown): PacoteBackupCompletoJson {
  if (!ehObjeto(raw)) {
    throw new Error('Arquivo de backup inválido.');
  }
  if (raw.tipo !== 'rateio-backup-completo' || raw.versao !== 1) {
    throw new Error('Este arquivo não é um backup completo válido do RateioDeDespesas.');
  }
  if (!Array.isArray(raw.eventos) || raw.eventos.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Estrutura incompleta no arquivo de backup.');
  }
  const evIds = new Set<string>();
  for (const ev of raw.eventos) {
    validarEventoObjeto(ev);
    const id = (ev as Record<string, unknown>).id as string;
    if (evIds.has(id)) {
      throw new Error('Arquivo de backup contém eventos com identificador duplicado.');
    }
    evIds.add(id);
  }
  validarParticipantesArray(raw.participantes);
  validarDespesasArray(raw.despesas);
  validarAdiantamentosArray(raw.adiantamentos);
  return raw as unknown as PacoteBackupCompletoJson;
}
