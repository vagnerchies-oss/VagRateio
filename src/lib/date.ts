/**
 * Utilitários de data no fuso horário local do dispositivo e validação de calendário real.
 */

export function ehDataCalendarioValida(ano: number, mes: number, dia: number): boolean {
  if (!Number.isInteger(ano) || !Number.isInteger(mes) || !Number.isInteger(dia)) return false;
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const dt = new Date(ano, mes - 1, dia);
  return dt.getFullYear() === ano && dt.getMonth() === mes - 1 && dt.getDate() === dia;
}

export function obterDataLocalHoje(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function formatarDataBR(dataIso: string): string {
  if (!dataIso || !/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) return dataIso;
  const [ano, mes, dia] = dataIso.split('-');
  return `${dia}/${mes}/${ano}`;
}

export function formatarPeriodoEvento(dataInicio: string, dataFim?: string): string {
  if (!dataFim || dataFim === dataInicio) {
    return formatarDataBR(dataInicio);
  }
  return `${formatarDataBR(dataInicio)} – ${formatarDataBR(dataFim)}`;
}
