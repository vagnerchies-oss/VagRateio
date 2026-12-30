import type {
  Adiantamento,
  Despesa,
  Evento,
  PacoteBackupCompletoJson,
  PacoteEventoJson,
  Participante,
  ResumoEvento,
} from '../types';
import { FORMAS_PAGAMENTO } from '../types';
import { ehDataCalendarioValida, formatarDataBR, formatarPeriodoEvento, obterDataLocalHoje } from './date';
import { ehDataUrlComprovanteValida } from './image';
import { diferencaAbsolutaEmCentavos, formatarBRL, somarValores } from './money';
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
  if (/[;,"\t\n\r]/.test(safe)) {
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

export const MAX_IMPORT_JSON_BYTES = 25 * 1024 * 1024;
export const MAX_IMPORT_BACKUP_JSON_BYTES = 80 * 1024 * 1024;
const MAX_VALOR_MONETARIO = 1e9;
const MAX_REGISTROS_POR_COLECAO = 5000;
const MAX_ITENS_POR_DESPESA = 1000;
const MAX_ANEXOS_POR_DESPESA = 30;
const MAX_PESOS_POR_ITEM = 500;
const CHAVES_PROTOTIPO = new Set(['__proto__', 'constructor', 'prototype']);
const FORMAS_PAGAMENTO_SET = new Set<string>(FORMAS_PAGAMENTO);
const TIPOS_ANEXO_SET = new Set<string>(['cupom', 'comprovante_pix', 'outro']);

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function validarRegistroBase(raw: unknown, nomeColecao: string): Record<string, unknown> {
  if (!ehObjeto(raw) || typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error(`Registro inválido em ${nomeColecao}: identificador ausente.`);
  }
  return raw;
}

function validarStringOpcional(valor: unknown, campo: string): void {
  if (valor === undefined || valor === null) return;
  if (typeof valor !== 'string') {
    throw new Error(`Campo de texto inválido (${campo}).`);
  }
}

function validarDataCalendario(valor: unknown, campo: string, obrigatoria: boolean): void {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatoria) {
      throw new Error(`Campo de data obrigatório ausente (${campo}).`);
    }
    return;
  }
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new Error(`Campo de data inválido (${campo}).`);
  }
  const [ano, mes, dia] = valor.split('-').map(Number);
  if (!ehDataCalendarioValida(ano, mes, dia)) {
    throw new Error(`Data de calendário inválida (${campo}).`);
  }
}

function validarTimestampObrigatorio(valor: unknown, campo: string): void {
  if (typeof valor !== 'string' || !valor.trim()) {
    throw new Error(`Campo obrigatório ausente ou inválido (${campo}).`);
  }
}

function validarAnexosOpcional(anexos: unknown): void {
  if (anexos === undefined) return;
  if (!Array.isArray(anexos) || anexos.length > MAX_ANEXOS_POR_DESPESA) {
    throw new Error('Lista de anexos inválida ou excede o limite permitido.');
  }
  const idsAnexos = new Set<string>();
  for (const ax of anexos) {
    if (
      !ehObjeto(ax) ||
      typeof ax.id !== 'string' ||
      !ax.id.trim() ||
      idsAnexos.has(ax.id) ||
      typeof ax.nome !== 'string' ||
      typeof ax.tipo !== 'string' ||
      !TIPOS_ANEXO_SET.has(ax.tipo) ||
      !ehDataUrlComprovanteValida(ax.data_url)
    ) {
      throw new Error('Anexo com formato, nome, tipo ou URL de dados inválida.');
    }
    idsAnexos.add(ax.id);
  }
}

function validarEventoObjeto(raw: unknown): void {
  const ev = validarRegistroBase(raw, 'eventos');
  if (typeof ev.nome !== 'string' || !ev.nome.trim()) {
    throw new Error('Dados do evento ausentes ou inválidos no JSON.');
  }
  if (ev.status !== undefined && ev.status !== 'ativo' && ev.status !== 'encerrado') {
    throw new Error('Status do evento inválido no JSON.');
  }
  validarDataCalendario(ev.data_inicio, 'data_inicio', true);
  validarDataCalendario(ev.data_fim, 'data_fim', false);
  validarStringOpcional(ev.observacoes, 'observacoes');
  validarTimestampObrigatorio(ev.created_at, 'created_at');
  validarTimestampObrigatorio(ev.updated_at, 'updated_at');
}

function validarParticipantesArray(
  raw: unknown,
  eventosPermitidos: Set<string>
): Map<string, Set<string>> {
  if (!Array.isArray(raw) || raw.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Lista de participantes inválida ou excede o limite permitido.');
  }
  const ids = new Set<string>();
  const porEvento = new Map<string, Set<string>>();
  for (const item of raw) {
    const p = validarRegistroBase(item, 'participantes');
    if (ids.has(p.id as string)) {
      throw new Error('Arquivo contém participantes com identificador duplicado.');
    }
    ids.add(p.id as string);
    if (typeof p.evento_id !== 'string' || typeof p.nome !== 'string') {
      throw new Error('Participante com campos obrigatórios inválidos.');
    }
    if (!eventosPermitidos.has(p.evento_id)) {
      throw new Error('Arquivo contém participante vinculado a evento inexistente ou divergente.');
    }
    validarStringOpcional(p.chave_pix, 'chave_pix');
    if (
      p.cota_fixa !== undefined &&
      (typeof p.cota_fixa !== 'number' ||
        !Number.isFinite(p.cota_fixa) ||
        p.cota_fixa < 0 ||
        p.cota_fixa > MAX_VALOR_MONETARIO)
    ) {
      throw new Error('Cota fixa de participante inválida.');
    }
    validarTimestampObrigatorio(p.created_at, 'created_at');
    let setEv = porEvento.get(p.evento_id);
    if (!setEv) {
      setEv = new Set<string>();
      porEvento.set(p.evento_id, setEv);
    }
    setEv.add(p.id as string);
  }
  return porEvento;
}

function validarDespesasArray(
  raw: unknown,
  eventosPermitidos: Set<string>,
  participantesPorEvento: Map<string, Set<string>>
): Map<string, Set<string>> {
  if (!Array.isArray(raw) || raw.length > MAX_REGISTROS_POR_COLECAO) {
    throw new Error('Lista de despesas inválida ou excede o limite permitido.');
  }
  const ids = new Set<string>();
  const porEvento = new Map<string, Set<string>>();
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
      Math.abs(d.valor_total) > MAX_VALOR_MONETARIO ||
      !Array.isArray(d.itens) ||
      d.itens.length > MAX_ITENS_POR_DESPESA
    ) {
      throw new Error('Despesa com estrutura ou valores inválidos.');
    }
    if (!eventosPermitidos.has(d.evento_id)) {
      throw new Error('Arquivo contém despesa vinculada a evento inexistente ou divergente.');
    }
    if (d.status !== undefined && d.status !== 'paga' && d.status !== 'pendente') {
      throw new Error('Status de despesa inválido no JSON.');
    }
    if (d.status !== 'pendente') {
      const partEv = participantesPorEvento.get(d.evento_id);
      if (!partEv || !partEv.has(d.pagador_id)) {
        throw new Error('Despesa paga possui pagador inexistente no evento.');
      }
    }
    if (d.origem !== undefined && d.origem !== 'manual' && d.origem !== 'cupom_ia') {
      throw new Error('Origem de despesa inválida no JSON.');
    }
    if (
      d.forma_pagamento !== undefined &&
      (typeof d.forma_pagamento !== 'string' || !FORMAS_PAGAMENTO_SET.has(d.forma_pagamento))
    ) {
      throw new Error('Forma de pagamento inválida na despesa.');
    }
    validarDataCalendario(d.data_despesa, 'data_despesa', true);
    validarStringOpcional(d.observacoes, 'observacoes');
    validarStringOpcional(d.comprovante_nome, 'comprovante_nome');
    validarTimestampObrigatorio(d.created_at, 'created_at');
    validarTimestampObrigatorio(d.updated_at, 'updated_at');
    if (d.foto_comprovante !== undefined && !ehDataUrlComprovanteValida(d.foto_comprovante)) {
      throw new Error('Comprovante de despesa com formato ou URL de dados inválida.');
    }
    validarAnexosOpcional(d.anexos);

    const itemIds = new Set<string>();
    const totaisItens: number[] = [];
    for (const sub of d.itens) {
      if (
        !ehObjeto(sub) ||
        typeof sub.id !== 'string' ||
        !sub.id.trim() ||
        itemIds.has(sub.id) ||
        typeof sub.valor_total !== 'number' ||
        !Number.isFinite(sub.valor_total) ||
        Math.abs(sub.valor_total) > MAX_VALOR_MONETARIO ||
        typeof sub.quantidade !== 'number' ||
        !Number.isFinite(sub.quantidade) ||
        typeof sub.valor_unitario !== 'number' ||
        !Number.isFinite(sub.valor_unitario) ||
        Math.abs(sub.valor_unitario) > MAX_VALOR_MONETARIO ||
        !Array.isArray(sub.participantes_ids) ||
        !sub.participantes_ids.every((pid) => typeof pid === 'string')
      ) {
        throw new Error('Item de despesa com estrutura, ID duplicado ou valores inválidos.');
      }
      itemIds.add(sub.id);
      totaisItens.push(sub.valor_total);
      if (sub.descricao !== undefined && typeof sub.descricao !== 'string') {
        throw new Error('Descrição de item inválida.');
      }
      if (sub.categoria !== undefined && typeof sub.categoria !== 'string') {
        throw new Error('Categoria de item inválida.');
      }
      validarStringOpcional(sub.unidade, 'unidade');
      if (sub.pesos !== undefined) {
        if (!ehObjeto(sub.pesos)) {
          throw new Error('Pesos de item de despesa inválidos.');
        }
        const entries = Object.entries(sub.pesos);
        if (entries.length > MAX_PESOS_POR_ITEM) {
          throw new Error('Quantidade de pesos no item excede o limite permitido.');
        }
        for (const [k, v] of entries) {
          if (
            CHAVES_PROTOTIPO.has(k) ||
            typeof v !== 'number' ||
            !Number.isFinite(v) ||
            v < 0 ||
            v > 1e6
          ) {
            throw new Error('Pesos de item de despesa inválidos.');
          }
        }
      }
    }

    if (diferencaAbsolutaEmCentavos(d.valor_total, somarValores(totaisItens)) > 0) {
      throw new Error('Valor total da despesa diverge da soma dos itens no JSON.');
    }

    let setEv = porEvento.get(d.evento_id);
    if (!setEv) {
      setEv = new Set<string>();
      porEvento.set(d.evento_id, setEv);
    }
    setEv.add(d.id as string);
  }
  return porEvento;
}

function validarAdiantamentosArray(
  raw: unknown,
  eventosPermitidos: Set<string>,
  participantesPorEvento: Map<string, Set<string>>,
  despesasPorEvento: Map<string, Set<string>>
): void {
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
      a.valor <= 0 ||
      a.valor > MAX_VALOR_MONETARIO
    ) {
      throw new Error('Adiantamento com estrutura ou valor inválido.');
    }
    if (!eventosPermitidos.has(a.evento_id)) {
      throw new Error('Arquivo contém adiantamento vinculado a evento inexistente ou divergente.');
    }
    const partEv = participantesPorEvento.get(a.evento_id);
    if (!partEv || !partEv.has(a.origem_id) || !partEv.has(a.destino_id)) {
      throw new Error('Adiantamento referencia participante inexistente no evento.');
    }
    if (a.despesa_id !== undefined) {
      if (typeof a.despesa_id !== 'string') {
        throw new Error('Referência de despesa inválida no adiantamento.');
      }
      const despEv = despesasPorEvento.get(a.evento_id);
      if (a.despesa_id && (!despEv || !despEv.has(a.despesa_id))) {
        throw new Error('Adiantamento referencia despesa inexistente no evento.');
      }
    }
    if (a.status !== undefined && a.status !== 'confirmado' && a.status !== 'previsto') {
      throw new Error('Status de adiantamento inválido no JSON.');
    }
    if (
      a.forma_pagamento !== undefined &&
      (typeof a.forma_pagamento !== 'string' || !FORMAS_PAGAMENTO_SET.has(a.forma_pagamento))
    ) {
      throw new Error('Forma de pagamento inválida no adiantamento.');
    }
    validarDataCalendario(a.data, 'data', true);
    validarStringOpcional(a.observacoes, 'observacoes');
    validarStringOpcional(a.comprovante_nome, 'comprovante_nome');
    validarTimestampObrigatorio(a.created_at, 'created_at');
    if (a.comprovante !== undefined && !ehDataUrlComprovanteValida(a.comprovante)) {
      throw new Error('Comprovante de adiantamento com formato ou URL de dados inválida.');
    }
    validarAnexosOpcional(a.anexos);
  }
}

export function validarPacoteEventoJson(raw: unknown): PacoteEventoJson {
  if (!ehObjeto(raw)) {
    throw new Error('Arquivo JSON inválido.');
  }
  if (raw.tipo === 'rateio-backup-completo') {
    throw new Error(
      'Este arquivo é um Backup Completo (todos os eventos). Para restaurá-lo, vá em Ajustes → Restaurar Backup (.json).'
    );
  }
  if (raw.tipo !== 'rateio-evento' || raw.versao !== 1) {
    throw new Error('Este arquivo não é um pacote válido de evento do RateioDeDespesas.');
  }
  validarEventoObjeto(raw.evento);
  const eventoId = (raw.evento as Record<string, unknown>).id as string;
  const permitidos = new Set([eventoId]);
  const partPorEvento = validarParticipantesArray(raw.participantes, permitidos);
  const despPorEvento = validarDespesasArray(raw.despesas, permitidos, partPorEvento);
  validarAdiantamentosArray(raw.adiantamentos, permitidos, partPorEvento, despPorEvento);
  return raw as unknown as PacoteEventoJson;
}

export function validarBackupCompletoJson(raw: unknown): PacoteBackupCompletoJson {
  if (!ehObjeto(raw)) {
    throw new Error('Arquivo de backup inválido.');
  }
  if (raw.tipo === 'rateio-evento') {
    throw new Error(
      'Este arquivo é de um Evento Individual. Para importá-lo, abra Meus Eventos → Importar (.json).'
    );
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
  const partPorEvento = validarParticipantesArray(raw.participantes, evIds);
  const despPorEvento = validarDespesasArray(raw.despesas, evIds, partPorEvento);
  validarAdiantamentosArray(raw.adiantamentos, evIds, partPorEvento, despPorEvento);
  return raw as unknown as PacoteBackupCompletoJson;
}
